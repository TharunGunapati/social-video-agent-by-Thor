-- Run this once in Supabase: SQL Editor > New query > paste > Run

create table features (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  status text default 'waiting',
  created_at timestamptz default now()
);

create table posts (
  id uuid primary key default gen_random_uuid(),
  feature_id uuid references features(id),
  script text,
  caption text,
  video_url text,
  platform text default 'none',
  status text default 'draft',
  created_at timestamptz default now()
);
