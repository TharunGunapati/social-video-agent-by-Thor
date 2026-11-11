// Runs sql/tables.sql + sql/002_v2.sql in an in-memory Postgres (PGlite) with a
// minimal stand-in for Supabase's auth schema, then checks the approval rules.
// Run: cd sql/tests && npm install && node db.test.mjs
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const here = new URL("..", import.meta.url);
const sql = (f) => readFileSync(new URL(f, here), "utf8");
const db = new PGlite();
process.on("unhandledRejection", (e) => { console.error("FAIL", e.message, e.query ?? ""); process.exit(1); });
let passed = 0;
const ok = (name) => { passed++; console.log("PASS", name); };

const OWNER = "11111111-1111-1111-1111-111111111111";
const VIEWER = "22222222-2222-2222-2222-222222222222";
const STRANGER = "33333333-3333-3333-3333-333333333333";

await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`);
await db.exec(sql("tables.sql"));
// Pre-existing v1 data, including a Reddit topic.
await db.exec(`
  insert into features (id, title, description, status) values
    ('aaaaaaaa-0000-0000-0000-000000000001', 'One-Click PDF Report', 'Exports stats to PDF.', 'scripted'),
    ('aaaaaaaa-0000-0000-0000-000000000002', 'Agents debate', E'SOURCE: reddit\\nreddit_id: abc123\\nsubreddit: r/marketing\\nlink: https://reddit.com/x\\n\\nbody', 'scripted');
  insert into posts (id, feature_id, script, caption, status) values
    ('bbbbbbbb-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Line one', 'cap', 'checked');
`);
await db.exec(sql("002_v2.sql"));
ok("migration applies on top of v1 data");
await db.exec(sql("002_v2.sql"));
ok("migration can be run twice safely");

await db.exec(`
  grant usage on schema public to authenticated, anon, service_role;
  -- Mimic Supabase defaults (broad grants), then re-apply the migration's revokes.
  grant all on all tables in schema public to authenticated, anon;
  grant execute on all functions in schema public to authenticated, anon;
  grant all on all tables in schema public to service_role;
  grant execute on all functions in schema public to service_role;
  select 1;
`);
await db.exec(sql("002_v2.sql"));
await db.exec(`
  insert into auth.users values ('${OWNER}', 'owner@x.test'), ('${VIEWER}', 'viewer@x.test'), ('${STRANGER}', 's@x.test');
`);

const POST = "bbbbbbbb-0000-0000-0000-000000000001";
const one = async (q, p) => (await db.query(q, p)).rows[0];
async function as(user, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
async function asService(fn) {
  await db.exec(`set role service_role;`);
  try { return await fn(); } finally { await db.exec(`reset role;`); }
}
async function rejects(promise, pattern, name) {
  await assert.rejects(promise, pattern); ok(name);
}

// Back-fill
let r = await one(`select source, source_meta->>'reddit_id' rid from features where id = 'aaaaaaaa-0000-0000-0000-000000000002'`);
assert.equal(r.source, "reddit"); assert.equal(r.rid, "abc123"); ok("reddit metadata moved into columns");
r = await one(`select p.current_version_id, v.version, p.title from posts p join content_versions v on v.id = p.current_version_id where p.id = $1`, [POST]);
assert.equal(r.version, 1); assert.equal(r.title, "One-Click PDF Report"); ok("existing post gets version 1");

// Membership
assert.equal((await as(OWNER, () => one(`select public.claim_default_workspace() r`))).r, "owner");
assert.equal((await as(STRANGER, () => one(`select public.claim_default_workspace() r`))).r, "needs_invite");
ok("first sign-in becomes owner; later sign-ins need an invite");
await as(OWNER, () => db.query(`select public.add_member('00000000-0000-0000-0000-000000000001', 'viewer@x.test', 'viewer')`));
ok("owner can add a viewer");

// RLS
assert.equal((await as(STRANGER, () => db.query(`select * from posts`))).rows.length, 0);
assert.equal((await as(OWNER, () => db.query(`select * from posts`))).rows.length, 1);
ok("non-members see no posts; members do");
await rejects(as(OWNER, () => db.query(`update posts set status = 'published'`)), /permission denied/, "signed-in users cannot write tables directly");
await rejects(as(VIEWER, () => db.query(`select public.add_feature('Something new', 'desc')`)), /not allowed/, "viewers cannot add features");
await rejects(as(OWNER, () => db.query(`select public.claim_publishing_job()`)), /permission denied/, "users cannot call worker functions");
await rejects(as(STRANGER, () => db.query(`select public.decide_approval($1, $1, 'approved')`, [POST])), /not allowed|out of date/, "non-members cannot approve");

// Versions are immutable
const v1 = (await one(`select current_version_id id from posts where id = $1`, [POST])).id;
await rejects(db.query(`update content_versions set script = 'x' where id = $1`, [v1]), /immutable/, "versions cannot be edited in place");

// Cannot approve before render
await rejects(as(OWNER, () => db.query(`select public.decide_approval($1, $2, 'approved')`, [POST, v1])), /before the video is rendered/, "cannot approve without a video");

// Cannot publish without approval, even as service role
await rejects(asService(() => db.query(`
  insert into approvals (workspace_id, post_id, version_id, decision) values ('00000000-0000-0000-0000-000000000001', $1, $2, 'rejected') returning id`, [POST, v1])
  .then(({ rows }) => db.query(`insert into publishing_jobs (workspace_id, post_id, version_id, approval_id, idempotency_key)
     values ('00000000-0000-0000-0000-000000000001', $1, $2, $3, 'k1')`, [POST, v1, rows[0].id]))), /publishing blocked/,
  "service role cannot queue publishing for an unapproved version");

// Render flow
const job = (await as(OWNER, () => one(`select public.request_render($1) id`, [POST]))).id;
const again = (await as(OWNER, () => one(`select public.request_render($1) id`, [POST]))).id;
assert.equal(job, again); ok("double-clicking render creates one job");
const claimed = await asService(() => db.query(`select * from public.claim_render_job()`));
assert.equal(claimed.rows.length, 1);
assert.equal((await asService(() => db.query(`select * from public.claim_render_job()`))).rows.length, 0);
ok("a render job can only be claimed once");
const v2 = (await asService(() => one(`select public.finish_render_job($1, 'ws/post/v.mp4', 31.5) id`, [job]))).id;
r = await one(`select status, current_version_id from posts where id = $1`, [POST]);
assert.equal(r.status, "awaiting_approval"); assert.equal(r.current_version_id, v2);
ok("finished render creates a new version awaiting approval");

// Stale approval
await rejects(as(OWNER, () => db.query(`select public.decide_approval($1, $2, 'approved')`, [POST, v1])), /out of date/, "cannot approve an old version");
await rejects(as(VIEWER, () => db.query(`select public.decide_approval($1, $2, 'approved')`, [POST, v2])), /not allowed/, "viewers cannot approve");
await rejects(as(OWNER, () => db.query(`select public.decide_approval($1, $2, 'rejected', '')`, [POST, v2])), /note/, "rejection needs a note");

// Approve -> one queued job
await as(OWNER, () => db.query(`select public.decide_approval($1, $2, 'approved')`, [POST, v2]));
await as(OWNER, () => db.query(`select public.decide_approval($1, $2, 'approved')`, [POST, v2]));
r = await db.query(`select status from publishing_jobs where post_id = $1`, [POST]);
assert.deepEqual(r.rows.map((x) => x.status), ["queued"]); ok("approving twice queues exactly one publishing job");

// Edit after approval -> job cancelled, cannot publish
await as(OWNER, () => db.query(`select public.save_script_version($1, 'Edited line', 'cap')`, [POST]));
r = await one(`select status from publishing_jobs where post_id = $1`, [POST]);
assert.equal(r.status, "cancelled"); ok("editing after approval cancels the queued publish");
assert.equal((await asService(() => db.query(`select * from public.claim_publishing_job()`))).rows.length, 0);
ok("nothing to publish after an edit");
await rejects(asService(() => db.query(`update publishing_jobs set status = 'queued' where post_id = $1`, [POST])),
  /publishing blocked/, "service role cannot revive a job for a changed version");

// Re-render, re-approve, publish, retry path
const job2 = (await as(OWNER, () => one(`select public.request_render($1) id`, [POST]))).id;
await asService(() => db.query(`select * from public.claim_render_job()`));
const v4 = (await asService(() => one(`select public.finish_render_job($1, 'ws/post/v4.mp4', 30) id`, [job2]))).id;
await as(OWNER, () => db.query(`select public.decide_approval($1, $2, 'approved')`, [POST, v4]));
const pj = (await asService(() => db.query(`select * from public.claim_publishing_job()`))).rows[0];
assert.equal(pj.version_id, v4);
assert.equal((await asService(() => one(`select public.fail_publishing_job($1, 'timeout', true) s`, [pj.id]))).s, "queued");
ok("a retryable publishing error goes back to the queue with backoff");
await db.query(`update publishing_jobs set scheduled_for = now() where id = $1`, [pj.id]);
const pj2 = (await asService(() => db.query(`select * from public.claim_publishing_job()`))).rows[0];
await asService(() => db.query(`select public.finish_publishing_job($1, 'yt123', 'https://youtube.com/watch?v=yt123', 'private')`, [pj2.id]));
r = await one(`select status, video_url from posts where id = $1`, [POST]);
assert.equal(r.status, "uploaded_private"); ok("successful publish records the YouTube link and privacy");

// Events
const kinds = (await db.query(`select kind from agent_events order by id`)).rows.map((x) => x.kind);
for (const k of ["render.queued", "review.ready", "approval.approved", "script.edited", "publish.failed", "publish.succeeded"]) assert.ok(kinds.includes(k), k);
ok("activity feed records each stage");

console.log(`\n${passed} database tests passed`);
