-- Prüfungssitzungen: Verlauf des Gesprächs mit Claude (pro Nutzerin/Nutzer, per RLS geschützt)
create table public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode text not null,
  area text not null,
  system text not null,
  messages jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index exam_sessions_user_id_idx on public.exam_sessions (user_id);

alter table public.exam_sessions enable row level security;

create policy "Eigene Sitzungen lesen" on public.exam_sessions
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Eigene Sitzungen anlegen" on public.exam_sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Eigene Sitzungen ändern" on public.exam_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Eigene Sitzungen löschen" on public.exam_sessions
  for delete to authenticated using ((select auth.uid()) = user_id);
