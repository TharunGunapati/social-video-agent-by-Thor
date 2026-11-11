import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const sql = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as $$ select null::uuid $$;`);
await db.exec(sql("tables.sql"));
await db.exec(`insert into features (title) values ('x'); insert into posts (feature_id, script) select id, 's' from features;`);
await db.exec(sql("002_v2.sql"));
await db.exec(sql("002_v2_rollback.sql"));
const { rows } = await db.query(`select (select count(*) from posts)::int p, (select count(*) from features)::int f,
  to_regclass('public.content_versions') cv`);
if (rows[0].p !== 1 || rows[0].f !== 1 || rows[0].cv !== null) { console.log("FAIL", rows); process.exit(1); }
console.log("PASS rollback removes v2 objects and keeps v1 data");
