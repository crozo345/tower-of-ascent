-- Production PostgreSQL / Supabase schema for Tower of Ascent Global Leaderboard
-- Deploy alongside a server-side Edge Function / API route (never write directly from client!)

create table if not exists public.leaderboard_runs (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique,
  nickname text not null check (char_length(nickname) between 2 and 16),
  mode text not null check (mode in ('checkpoint', 'classic')),
  character_id text not null check (character_id in ('boy', 'girl')),
  skin_id text not null default 'crimson',
  time_ms integer not null check (time_ms >= 60000),
  falls integer not null default 0 check (falls >= 0),
  coins integer not null default 0 check (coins >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_leaderboard_mode_time
  on public.leaderboard_runs (mode, time_ms asc);

-- Enable Row Level Security: public read-only; inserts/updates strictly via verified service-role backend!
alter table public.leaderboard_runs enable row level security;

create policy "Public read top leaderboard"
  on public.leaderboard_runs
  for select
  to anon, authenticated
  using (true);
