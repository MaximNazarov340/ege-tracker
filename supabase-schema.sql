-- Выполнить один раз в Supabase SQL Editor.
create table if not exists public.solutions (
  user_id uuid not null references auth.users(id) on delete cascade,
  task integer not null check (task between 1 and 27),
  hash text not null,
  name text not null,
  device text not null,
  first_seen timestamptz not null default now(),
  primary key (user_id, task, hash)
);

alter table public.solutions enable row level security;
create policy "Users can read own solutions" on public.solutions
  for select using (auth.uid() = user_id);
create policy "Users can insert own solutions" on public.solutions
  for insert with check (auth.uid() = user_id);
create policy "Users can update own solutions" on public.solutions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.exam_results (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date date not null,
  score integer not null check (score between 0 and 100),
  comment text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.exam_results enable row level security;
create policy "Users can manage own exam results" on public.exam_results
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.manual_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  counts jsonb not null default '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.manual_progress enable row level security;
create policy "Users can manage own manual progress" on public.manual_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
