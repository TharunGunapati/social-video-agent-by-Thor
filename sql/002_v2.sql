-- Social Video Agent v2: versions, approvals, jobs, activity, security.
-- Run once in Supabase: SQL Editor > New query > paste > Run.
-- Additive: existing `features` and `posts` rows are kept.
-- Rollback: sql/002_v2_rollback.sql (drops only what this file adds).

begin;

-- ---------------------------------------------------------------------------
-- Workspaces and members
-- ---------------------------------------------------------------------------
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  timezone text not null default 'Europe/London',
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'reviewer'
    check (role in ('owner', 'admin', 'reviewer', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists workspace_members_user_idx on public.workspace_members(user_id);

-- One default workspace holds all existing data.
insert into public.workspaces (id, name)
values ('00000000-0000-0000-0000-000000000001', 'ReStructure AI')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Extend existing tables
-- ---------------------------------------------------------------------------
alter table public.features
  add column if not exists workspace_id uuid not null
    default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  add column if not exists source text not null default 'company',
  add column if not exists source_url text,
  add column if not exists source_meta jsonb not null default '{}'::jsonb,
  add column if not exists audience text,
  add column if not exists tone text,
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.features add constraint features_source_check
    check (source in ('company', 'reddit', 'rss', 'manual'));
exception when duplicate_object then null; end $$;

update public.features
set source = 'reddit',
    source_url = nullif(substring(description from 'link: ([^\n]+)'), ''),
    source_meta = jsonb_build_object(
      'reddit_id', substring(description from 'reddit_id: ([^\n]+)'),
      'subreddit', substring(description from 'subreddit: ([^\n]+)'))
where description like 'SOURCE: reddit%' and source = 'company';

alter table public.posts
  add column if not exists workspace_id uuid not null
    default '00000000-0000-0000-0000-000000000001' references public.workspaces(id),
  add column if not exists title text,
  add column if not exists current_version_id uuid,
  add column if not exists last_error text,
  add column if not exists checks jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists features_ws_status_idx on public.features(workspace_id, status, created_at desc);
create index if not exists posts_ws_status_idx on public.posts(workspace_id, status, created_at desc);
create index if not exists posts_feature_idx on public.posts(feature_id);

-- ---------------------------------------------------------------------------
-- Immutable content versions. Approval applies to exactly one version.
-- ---------------------------------------------------------------------------
create table if not exists public.content_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  post_id uuid not null references public.posts(id) on delete cascade,
  version int not null,
  title text,
  script text not null,
  caption text,
  video_path text,           -- object path in the private `videos` bucket
  duration_seconds numeric,
  template text,
  voice text,
  model text,                -- which AI model wrote the script
  content_hash text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (post_id, version)
);
create index if not exists content_versions_post_idx on public.content_versions(post_id, version desc);

do $$ begin
  alter table public.posts add constraint posts_current_version_fk
    foreign key (current_version_id) references public.content_versions(id) on delete set null;
exception when duplicate_object then null; end $$;

create or replace function public.content_versions_before_insert()
returns trigger language plpgsql as $$
begin
  select p.workspace_id into new.workspace_id from public.posts p where p.id = new.post_id;
  select coalesce(max(v.version), 0) + 1 into new.version
    from public.content_versions v where v.post_id = new.post_id;
  new.content_hash := encode(sha256(convert_to(
    coalesce(new.title, '') || chr(31) || new.script || chr(31) ||
    coalesce(new.caption, '') || chr(31) || coalesce(new.video_path, ''), 'UTF8')), 'hex');
  return new;
end $$;

create or replace function public.content_versions_after_insert()
returns trigger language plpgsql as $$
begin
  -- The newest version becomes current. Anything queued for an older version is cancelled,
  -- so a change after approval always needs a fresh approval.
  update public.posts
     set current_version_id = new.id,
         script = new.script,
         caption = new.caption,
         title = coalesce(new.title, title),
         status = case when new.video_path is not null then 'awaiting_approval' else status end,
         updated_at = now()
   where id = new.post_id;

  update public.publishing_jobs
     set status = 'cancelled', last_error = 'Content changed after approval', updated_at = now()
   where post_id = new.post_id and version_id <> new.id and status = 'queued';
  return new;
end $$;

create or replace function public.content_versions_immutable()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;  -- allowed only as part of deleting the whole post
  end if;
  raise exception 'content versions are immutable; create a new version instead';
end $$;

-- ---------------------------------------------------------------------------
-- Approvals
-- ---------------------------------------------------------------------------
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  post_id uuid not null references public.posts(id) on delete cascade,
  version_id uuid not null references public.content_versions(id) on delete cascade,
  decision text not null check (decision in ('approved', 'rejected', 'changes_requested')),
  note text,
  reviewer_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists approvals_version_idx on public.approvals(version_id, created_at desc);
create index if not exists approvals_post_idx on public.approvals(post_id, created_at desc);

-- True only when the latest decision on this version is 'approved'
-- and the version is still the post's current version.
create or replace function public.version_is_approved(p_version_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
      from public.content_versions v
      join public.posts p on p.id = v.post_id and p.current_version_id = v.id
     where v.id = p_version_id
       and v.video_path is not null
       and (select a.decision from public.approvals a
             where a.version_id = v.id
             order by a.created_at desc, a.id desc limit 1) = 'approved'
  );
$$;

-- ---------------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------------
create table if not exists public.render_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  post_id uuid not null references public.posts(id) on delete cascade,
  source_version_id uuid not null references public.content_versions(id) on delete cascade,
  output_version_id uuid references public.content_versions(id) on delete set null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  template text not null default 'text_cards',
  voice text not null default 'gtts',
  attempts int not null default 0,
  max_attempts int not null default 3,
  idempotency_key text not null unique,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists render_jobs_queue_idx on public.render_jobs(status, run_after);

create table if not exists public.publishing_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  post_id uuid not null references public.posts(id) on delete cascade,
  version_id uuid not null references public.content_versions(id) on delete cascade,
  approval_id uuid not null references public.approvals(id),
  platform text not null default 'youtube' check (platform in ('youtube')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  scheduled_for timestamptz not null default now(),
  attempts int not null default 0,
  max_attempts int not null default 3,
  idempotency_key text not null unique,
  external_id text,
  external_url text,
  privacy text,
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists publishing_jobs_queue_idx on public.publishing_jobs(status, scheduled_for);
create index if not exists publishing_jobs_post_idx on public.publishing_jobs(post_id);

-- Server-side gate: a publishing job can only be created, started or completed
-- for an approved, current version. This holds even for the service-role key.
create or replace function public.publishing_jobs_guard()
returns trigger language plpgsql as $$
begin
  if new.status in ('queued', 'running', 'succeeded')
     and (tg_op = 'INSERT' or new.status is distinct from old.status)
     and not public.version_is_approved(new.version_id) then
    raise exception 'publishing blocked: version % is not the approved current version', new.version_id
      using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Activity feed and audit trail
-- ---------------------------------------------------------------------------
create table if not exists public.agent_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null default '00000000-0000-0000-0000-000000000001'
    references public.workspaces(id),
  post_id uuid references public.posts(id) on delete cascade,
  feature_id uuid references public.features(id) on delete cascade,
  kind text not null,
  level text not null default 'info' check (level in ('info', 'success', 'warning', 'error')),
  message text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_events_ws_idx on public.agent_events(workspace_id, created_at desc);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id),
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_ws_idx on public.audit_logs(workspace_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
drop trigger if exists content_versions_bi on public.content_versions;
create trigger content_versions_bi before insert on public.content_versions
  for each row execute function public.content_versions_before_insert();
drop trigger if exists content_versions_ai on public.content_versions;
create trigger content_versions_ai after insert on public.content_versions
  for each row execute function public.content_versions_after_insert();
drop trigger if exists content_versions_no_change on public.content_versions;
create trigger content_versions_no_change before update or delete on public.content_versions
  for each row execute function public.content_versions_immutable();
drop trigger if exists publishing_jobs_gate on public.publishing_jobs;
create trigger publishing_jobs_gate before insert or update on public.publishing_jobs
  for each row execute function public.publishing_jobs_guard();

-- ---------------------------------------------------------------------------
-- Membership helpers
-- ---------------------------------------------------------------------------
create or replace function public.member_role(p_workspace uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.workspace_members
   where workspace_id = p_workspace and user_id = auth.uid();
$$;

create or replace function public.is_member(p_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.member_role(p_workspace) is not null;
$$;

create or replace function public.can_edit(p_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.member_role(p_workspace) in ('owner', 'admin', 'reviewer'), false);
$$;

-- First person to sign in becomes owner of the default workspace.
-- Everyone after that must be added by an owner (add_member).
create or replace function public.claim_default_workspace()
returns text language plpgsql security definer set search_path = public as $$
declare ws uuid := '00000000-0000-0000-0000-000000000001';
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from workspace_members where workspace_id = ws and user_id = auth.uid()) then
    return 'already_member';
  end if;
  if exists (select 1 from workspace_members where workspace_id = ws) then
    return 'needs_invite';
  end if;
  insert into workspace_members (workspace_id, user_id, role) values (ws, auth.uid(), 'owner');
  insert into audit_logs (workspace_id, actor_id, action, entity, entity_id)
    values (ws, auth.uid(), 'workspace.claimed', 'workspace', ws);
  return 'owner';
end $$;

create or replace function public.add_member(p_workspace uuid, p_email text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if coalesce(public.member_role(p_workspace), '') not in ('owner', 'admin') then
    raise exception 'only owners and admins can add members';
  end if;
  if p_role not in ('admin', 'reviewer', 'viewer') then raise exception 'invalid role'; end if;
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then raise exception 'that person must sign in once before being added'; end if;
  insert into workspace_members (workspace_id, user_id, role) values (p_workspace, uid, p_role)
    on conflict (workspace_id, user_id) do update set role = excluded.role;
  insert into audit_logs (workspace_id, actor_id, action, entity, entity_id, meta)
    values (p_workspace, auth.uid(), 'member.added', 'user', uid, jsonb_build_object('role', p_role));
end $$;

-- ---------------------------------------------------------------------------
-- Actions called by signed-in users (dashboard)
-- ---------------------------------------------------------------------------

-- Approve / reject / request changes on the CURRENT version only.
create or replace function public.decide_approval(
  p_post uuid, p_version uuid, p_decision text, p_note text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  p public.posts%rowtype;
  v public.content_versions%rowtype;
  approval uuid;
begin
  select * into p from posts where id = p_post for update;
  if not found then raise exception 'post not found'; end if;
  if not public.can_edit(p.workspace_id) then raise exception 'not allowed'; end if;
  if p.current_version_id is distinct from p_version then
    raise exception 'this version is out of date; reload and review the latest version';
  end if;
  select * into v from content_versions where id = p_version;
  if p_decision not in ('approved', 'rejected', 'changes_requested') then
    raise exception 'invalid decision';
  end if;
  if p_decision = 'approved' and v.video_path is null then
    raise exception 'cannot approve before the video is rendered';
  end if;
  if p_decision <> 'approved' and coalesce(trim(p_note), '') = '' then
    raise exception 'please add a note explaining the decision';
  end if;
  if exists (select 1 from publishing_jobs where post_id = p_post and status = 'running') then
    raise exception 'publishing is in progress for this post';
  end if;

  insert into approvals (workspace_id, post_id, version_id, decision, note, reviewer_id)
    values (p.workspace_id, p_post, p_version, p_decision, p_note, auth.uid())
    returning id into approval;

  update posts set status = p_decision, updated_at = now() where id = p_post;

  if p_decision = 'approved' then
    insert into publishing_jobs (workspace_id, post_id, version_id, approval_id, platform, idempotency_key)
      values (p.workspace_id, p_post, p_version, approval, 'youtube', 'youtube:' || p_version)
      on conflict (idempotency_key) do update
        set status = 'queued', approval_id = excluded.approval_id, attempts = 0, last_error = null
        where publishing_jobs.status in ('cancelled', 'failed');
  else
    update publishing_jobs set status = 'cancelled', last_error = 'Approval withdrawn'
      where post_id = p_post and status = 'queued';
  end if;

  insert into agent_events (workspace_id, post_id, kind, level, message, meta)
    values (p.workspace_id, p_post, 'approval.' || p_decision,
            case p_decision when 'approved' then 'success' else 'warning' end,
            case p_decision
              when 'approved' then 'Approval granted for version ' || v.version
              when 'rejected' then 'Rejected version ' || v.version
              else 'Changes requested on version ' || v.version end,
            jsonb_build_object('version_id', p_version, 'note', p_note));
  insert into audit_logs (workspace_id, actor_id, action, entity, entity_id, meta)
    values (p.workspace_id, auth.uid(), 'approval.' || p_decision, 'content_version', p_version,
            jsonb_build_object('post_id', p_post, 'note', p_note, 'content_hash', v.content_hash));
  return approval;
end $$;

-- Save an edited script as a new version. Any earlier approval no longer applies.
create or replace function public.save_script_version(
  p_post uuid, p_script text, p_caption text, p_title text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  p public.posts%rowtype;
  new_id uuid;
begin
  select * into p from posts where id = p_post for update;
  if not found then raise exception 'post not found'; end if;
  if not public.can_edit(p.workspace_id) then raise exception 'not allowed'; end if;
  if coalesce(trim(p_script), '') = '' then raise exception 'script cannot be empty'; end if;
  if length(p_script) > 4000 or length(coalesce(p_caption, '')) > 2000 then
    raise exception 'script or caption is too long';
  end if;
  if exists (select 1 from publishing_jobs where post_id = p_post and status = 'running') then
    raise exception 'publishing is in progress for this post';
  end if;
  insert into content_versions (post_id, script, caption, title, created_by, model)
    values (p_post, p_script, p_caption, coalesce(p_title, p.title), auth.uid(), 'human edit')
    returning id into new_id;
  update posts set status = 'scripted', updated_at = now() where id = p_post;
  insert into agent_events (workspace_id, post_id, kind, level, message)
    values (p.workspace_id, p_post, 'script.edited', 'info', 'Script edited; a new render and approval are needed');
  insert into audit_logs (workspace_id, actor_id, action, entity, entity_id)
    values (p.workspace_id, auth.uid(), 'script.edited', 'content_version', new_id);
  return new_id;
end $$;

-- Ask for a render of the current version.
create or replace function public.request_render(
  p_post uuid, p_template text default 'text_cards', p_voice text default 'gtts'
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  p public.posts%rowtype;
  job uuid;
begin
  select * into p from posts where id = p_post for update;
  if not found then raise exception 'post not found'; end if;
  if not public.can_edit(p.workspace_id) then raise exception 'not allowed'; end if;
  if p.current_version_id is null then raise exception 'write a script first'; end if;
  if p.status = 'blocked' then raise exception 'this script failed the safety checks'; end if;
  if p_template not in ('text_cards') or p_voice not in ('gtts', 'elevenlabs') then
    raise exception 'unknown template or voice';
  end if;
  insert into render_jobs (workspace_id, post_id, source_version_id, template, voice, idempotency_key, created_by)
    values (p.workspace_id, p_post, p.current_version_id, p_template, p_voice,
            'render:' || p.current_version_id || ':' || p_template || ':' || p_voice, auth.uid())
    on conflict (idempotency_key) do update
      set status = 'queued', attempts = 0, last_error = null, run_after = now()
      where render_jobs.status in ('failed', 'cancelled')
    returning id into job;
  if job is null then
    select id into job from render_jobs
     where idempotency_key = 'render:' || p.current_version_id || ':' || p_template || ':' || p_voice;
  end if;
  update posts set status = 'render_queued', updated_at = now() where id = p_post;
  insert into agent_events (workspace_id, post_id, kind, level, message)
    values (p.workspace_id, p_post, 'render.queued', 'info', 'Render requested');
  return job;
end $$;

create or replace function public.retry_job(p_kind text, p_job uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if p_kind = 'render' then
    select workspace_id into ws from render_jobs where id = p_job;
    if not public.can_edit(ws) then raise exception 'not allowed'; end if;
    update render_jobs set status = 'queued', attempts = 0, last_error = null, run_after = now()
     where id = p_job and status = 'failed';
  elsif p_kind = 'publish' then
    select workspace_id into ws from publishing_jobs where id = p_job;
    if not public.can_edit(ws) then raise exception 'not allowed'; end if;
    update publishing_jobs set status = 'queued', attempts = 0, last_error = null, scheduled_for = now()
     where id = p_job and status = 'failed';  -- guard trigger re-checks approval
  else
    raise exception 'unknown job kind';
  end if;
end $$;

create or replace function public.cancel_job(p_kind text, p_job uuid)
returns void language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  if p_kind = 'render' then
    select workspace_id into ws from render_jobs where id = p_job;
    if not public.can_edit(ws) then raise exception 'not allowed'; end if;
    update render_jobs set status = 'cancelled' where id = p_job and status = 'queued';
  elsif p_kind = 'publish' then
    select workspace_id into ws from publishing_jobs where id = p_job;
    if not public.can_edit(ws) then raise exception 'not allowed'; end if;
    update publishing_jobs set status = 'cancelled' where id = p_job and status = 'queued';
  else
    raise exception 'unknown job kind';
  end if;
end $$;

create or replace function public.add_feature(
  p_title text, p_description text, p_audience text default null, p_tone text default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare ws uuid := '00000000-0000-0000-0000-000000000001'; fid uuid;
begin
  if not public.can_edit(ws) then raise exception 'not allowed'; end if;
  if length(trim(coalesce(p_title, ''))) < 3 then raise exception 'title is too short'; end if;
  insert into features (workspace_id, title, description, audience, tone, source, status)
    values (ws, trim(p_title), p_description, p_audience, p_tone, 'company', 'waiting')
    returning id into fid;
  insert into agent_events (workspace_id, feature_id, kind, level, message)
    values (ws, fid, 'feature.added', 'info', 'Feature added: ' || trim(p_title));
  return fid;
end $$;

-- ---------------------------------------------------------------------------
-- Worker functions (service role only; used by GitHub Actions)
-- ---------------------------------------------------------------------------
create or replace function public.claim_render_job()
returns setof public.render_jobs language plpgsql security definer set search_path = public as $$
begin
  -- Jobs stuck in 'running' for over 30 minutes are treated as interrupted.
  update render_jobs set status = 'queued', locked_at = null, last_error = 'Interrupted; retrying'
   where status = 'running' and locked_at < now() - interval '30 minutes' and attempts < max_attempts;
  update render_jobs set status = 'failed', last_error = coalesce(last_error, 'Interrupted too many times')
   where status = 'running' and locked_at < now() - interval '30 minutes' and attempts >= max_attempts;

  return query
  update render_jobs r set status = 'running', attempts = r.attempts + 1, locked_at = now(), updated_at = now()
   where r.id = (select id from render_jobs
                  where status = 'queued' and run_after <= now()
                  order by created_at limit 1 for update skip locked)
  returning r.*;
end $$;

create or replace function public.finish_render_job(p_job uuid, p_video_path text, p_duration numeric)
returns uuid language plpgsql security definer set search_path = public as $$
declare j public.render_jobs%rowtype; src public.content_versions%rowtype; out_id uuid;
begin
  select * into j from render_jobs where id = p_job for update;
  if j.status <> 'running' then raise exception 'render job is not running'; end if;
  select * into src from content_versions where id = j.source_version_id;
  if (select current_version_id from posts where id = j.post_id) is distinct from src.id then
    update render_jobs set status = 'cancelled', last_error = 'Script changed during render' where id = p_job;
    return null;
  end if;
  insert into content_versions (post_id, title, script, caption, video_path, duration_seconds,
                                template, voice, model, created_by)
    values (src.post_id, src.title, src.script, src.caption, p_video_path, p_duration,
            j.template, j.voice, src.model, src.created_by)
    returning id into out_id;
  update render_jobs set status = 'succeeded', output_version_id = out_id, last_error = null where id = p_job;
  insert into agent_events (workspace_id, post_id, kind, level, message, meta)
    values (j.workspace_id, j.post_id, 'review.ready', 'success', 'Video ready for review',
            jsonb_build_object('version_id', out_id));
  return out_id;
end $$;

create or replace function public.fail_render_job(p_job uuid, p_error text)
returns text language plpgsql security definer set search_path = public as $$
declare j public.render_jobs%rowtype; final text;
begin
  select * into j from render_jobs where id = p_job for update;
  final := case when j.attempts >= j.max_attempts then 'failed' else 'queued' end;
  update render_jobs
     set status = final, last_error = left(p_error, 2000), locked_at = null,
         run_after = now() + make_interval(mins => power(2, j.attempts)::int)
   where id = p_job;
  if final = 'failed' then
    update posts set status = 'render_failed', last_error = left(p_error, 2000) where id = j.post_id;
  end if;
  insert into agent_events (workspace_id, post_id, kind, level, message)
    values (j.workspace_id, j.post_id, 'render.failed', case final when 'failed' then 'error' else 'warning' end,
            case final when 'failed' then 'Rendering failed: ' else 'Rendering error, will retry: ' end
              || left(p_error, 300));
  return final;
end $$;

create or replace function public.claim_publishing_job()
returns setof public.publishing_jobs language plpgsql security definer set search_path = public as $$
begin
  -- A job stuck in 'running' may already have uploaded; it goes to 'failed' for a person to check,
  -- never straight back to the queue.
  update publishing_jobs set status = 'failed',
         last_error = 'Interrupted during upload. Check YouTube Studio before retrying.'
   where status = 'running' and locked_at < now() - interval '30 minutes';

  return query
  update publishing_jobs j set status = 'running', attempts = j.attempts + 1, locked_at = now()
   where j.id = (select id from publishing_jobs
                  where status = 'queued' and scheduled_for <= now()
                  order by scheduled_for limit 1 for update skip locked)
  returning j.*;
end $$;

create or replace function public.finish_publishing_job(
  p_job uuid, p_external_id text, p_url text, p_privacy text
) returns void language plpgsql security definer set search_path = public as $$
declare j public.publishing_jobs%rowtype;
begin
  select * into j from publishing_jobs where id = p_job for update;
  update publishing_jobs set status = 'succeeded', external_id = p_external_id, external_url = p_url,
         privacy = p_privacy, last_error = null where id = p_job;
  update posts set status = case when p_privacy = 'public' then 'published' else 'uploaded_private' end,
         video_url = p_url, platform = j.platform, updated_at = now() where id = j.post_id;
  update features set status = 'published' where id = (select feature_id from posts where id = j.post_id);
  insert into agent_events (workspace_id, post_id, kind, level, message, meta)
    values (j.workspace_id, j.post_id, 'publish.succeeded', 'success',
            'Uploaded to YouTube (' || p_privacy || ')', jsonb_build_object('url', p_url));
end $$;

create or replace function public.fail_publishing_job(p_job uuid, p_error text, p_retryable boolean)
returns text language plpgsql security definer set search_path = public as $$
declare j public.publishing_jobs%rowtype; final text;
begin
  select * into j from publishing_jobs where id = p_job for update;
  final := case when p_retryable and j.attempts < j.max_attempts then 'queued' else 'failed' end;
  if final = 'queued' and not public.version_is_approved(j.version_id) then final := 'cancelled'; end if;
  update publishing_jobs
     set status = final, last_error = left(p_error, 2000), locked_at = null,
         scheduled_for = now() + make_interval(mins => 5 * power(2, j.attempts)::int)
   where id = p_job;
  if final = 'failed' then
    update posts set status = 'publish_failed', last_error = left(p_error, 2000) where id = j.post_id;
  end if;
  insert into agent_events (workspace_id, post_id, kind, level, message)
    values (j.workspace_id, j.post_id, 'publish.failed', case final when 'queued' then 'warning' else 'error' end,
            'Publishing failed: ' || left(p_error, 300));
  return final;
end $$;

-- Only the service role may call worker functions.
revoke execute on function public.claim_render_job() from public, anon, authenticated;
revoke execute on function public.finish_render_job(uuid, text, numeric) from public, anon, authenticated;
revoke execute on function public.fail_render_job(uuid, text) from public, anon, authenticated;
revoke execute on function public.claim_publishing_job() from public, anon, authenticated;
revoke execute on function public.finish_publishing_job(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.fail_publishing_job(uuid, text, boolean) from public, anon, authenticated;
revoke execute on function public.decide_approval(uuid, uuid, text, text) from public, anon;
revoke execute on function public.save_script_version(uuid, text, text, text) from public, anon;
revoke execute on function public.request_render(uuid, text, text) from public, anon;
revoke execute on function public.retry_job(text, uuid) from public, anon;
revoke execute on function public.cancel_job(text, uuid) from public, anon;
revoke execute on function public.add_feature(text, text, text, text) from public, anon;
revoke execute on function public.add_member(uuid, text, text) from public, anon;
revoke execute on function public.claim_default_workspace() from public, anon;

grant execute on function public.decide_approval(uuid, uuid, text, text),
  public.save_script_version(uuid, text, text, text), public.request_render(uuid, text, text),
  public.retry_job(text, uuid), public.cancel_job(text, uuid), public.add_feature(text, text, text, text),
  public.add_member(uuid, text, text), public.claim_default_workspace(),
  public.is_member(uuid), public.can_edit(uuid), public.member_role(uuid), public.version_is_approved(uuid)
  to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.claim_render_job(), public.finish_render_job(uuid, text, numeric),
      public.fail_render_job(uuid, text), public.claim_publishing_job(),
      public.finish_publishing_job(uuid, text, text, text), public.fail_publishing_job(uuid, text, boolean)
      to service_role;
  end if;
end $$;

-- Signed-in users may read (Row Level Security limits which rows); the agent's
-- service role may do everything. Explicit, so this does not depend on project defaults.
grant select on public.workspaces, public.workspace_members, public.features, public.posts,
  public.content_versions, public.approvals, public.render_jobs, public.publishing_jobs,
  public.agent_events, public.audit_logs to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on public.workspaces, public.workspace_members, public.features, public.posts,
      public.content_versions, public.approvals, public.render_jobs, public.publishing_jobs,
      public.agent_events, public.audit_logs to service_role;
    grant usage, select on all sequences in schema public to service_role;
  end if;
end $$;

-- Signed-in users and anonymous visitors never write tables directly.
revoke insert, update, delete, truncate on public.workspaces, public.workspace_members, public.features,
  public.posts, public.content_versions, public.approvals, public.render_jobs, public.publishing_jobs,
  public.agent_events, public.audit_logs from anon, authenticated;
revoke all on public.workspaces, public.workspace_members, public.features, public.posts,
  public.content_versions, public.approvals, public.render_jobs, public.publishing_jobs,
  public.agent_events, public.audit_logs from anon;

-- ---------------------------------------------------------------------------
-- Row Level Security: members can read their workspace; all writes go through
-- the functions above. The service role (agent) bypasses RLS.
-- ---------------------------------------------------------------------------
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.features enable row level security;
alter table public.posts enable row level security;
alter table public.content_versions enable row level security;
alter table public.approvals enable row level security;
alter table public.render_jobs enable row level security;
alter table public.publishing_jobs enable row level security;
alter table public.agent_events enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists ws_read on public.workspaces;
create policy ws_read on public.workspaces for select to authenticated using (public.is_member(id));
drop policy if exists members_read on public.workspace_members;
create policy members_read on public.workspace_members for select to authenticated
  using (public.is_member(workspace_id));

do $$
declare t text;
begin
  foreach t in array array['features', 'posts', 'content_versions', 'approvals', 'render_jobs',
                           'publishing_jobs', 'agent_events', 'audit_logs'] loop
    execute format('drop policy if exists member_read on public.%I', t);
    execute format('create policy member_read on public.%I for select to authenticated using (public.is_member(workspace_id))', t);
  end loop;
end $$;

-- Back-fill: every existing post with a script gets version 1.
insert into public.content_versions (post_id, script, caption, model)
select p.id, p.script, p.caption, 'imported'
  from public.posts p
 where p.script is not null and p.current_version_id is null;

update public.posts p set title = f.title
  from public.features f where f.id = p.feature_id and p.title is null;

commit;

-- ---------------------------------------------------------------------------
-- Storage: private bucket for rendered videos (Supabase only).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public) values ('videos', 'videos', false)
      on conflict (id) do update set public = false;
    execute 'drop policy if exists videos_member_read on storage.objects';
    execute $p$create policy videos_member_read on storage.objects for select to authenticated
      using (bucket_id = 'videos' and public.is_member(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;
