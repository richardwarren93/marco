-- Optional dedicated table for user bug reports (with screenshots stored in feed-images/bug-reports/*).
-- Note: /api/bug-reports also mirrors reports into user_preferences.taste_profile.bug_reports so
-- reporting works immediately even before this migration is applied.

create table if not exists public.bug_reports (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text,
  display_name text,
  category text not null default 'broken',
  page text,
  description text not null,
  screenshots jsonb not null default '[]'::jsonb,
  user_agent text,
  viewport text,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create index if not exists bug_reports_user_id_created_at_idx
  on public.bug_reports (user_id, created_at desc);

create index if not exists bug_reports_created_at_idx
  on public.bug_reports (created_at desc);

alter table public.bug_reports enable row level security;

drop policy if exists "Users can view their own bug reports" on public.bug_reports;
create policy "Users can view their own bug reports"
  on public.bug_reports
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own bug reports" on public.bug_reports;
create policy "Users can insert their own bug reports"
  on public.bug_reports
  for insert
  with check (auth.uid() = user_id);
