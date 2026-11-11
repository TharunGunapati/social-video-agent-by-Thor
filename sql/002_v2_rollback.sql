-- Undo sql/002_v2.sql. Keeps the original features/posts data and columns
-- (extra columns are harmless to the v1 scripts). Run only if you need to go back.
begin;
drop table if exists public.publishing_jobs cascade;
drop table if exists public.render_jobs cascade;
drop table if exists public.approvals cascade;
alter table public.posts drop constraint if exists posts_current_version_fk;
update public.posts set current_version_id = null;
drop table if exists public.content_versions cascade;
drop table if exists public.agent_events cascade;
drop table if exists public.audit_logs cascade;
drop function if exists public.version_is_approved(uuid), public.member_role(uuid), public.is_member(uuid),
  public.can_edit(uuid), public.claim_default_workspace(), public.add_member(uuid, text, text),
  public.decide_approval(uuid, uuid, text, text), public.save_script_version(uuid, text, text, text),
  public.request_render(uuid, text, text), public.retry_job(text, uuid), public.cancel_job(text, uuid),
  public.add_feature(text, text, text, text), public.claim_render_job(),
  public.finish_render_job(uuid, text, numeric), public.fail_render_job(uuid, text),
  public.claim_publishing_job(), public.finish_publishing_job(uuid, text, text, text),
  public.fail_publishing_job(uuid, text, boolean), public.content_versions_before_insert(),
  public.content_versions_after_insert(), public.content_versions_immutable(),
  public.publishing_jobs_guard() cascade;
alter table public.features disable row level security;
alter table public.posts disable row level security;
commit;
