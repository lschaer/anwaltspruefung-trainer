-- Eigene Quellen (Gesetze, Entscheide, Zusammenfassungen) pro Nutzerin/Nutzer, als extrahierter Text
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  areas text[] not null default '{}',
  content text not null check (char_length(content) between 1 and 2000000),
  chars integer not null,
  created_at timestamptz not null default now()
);

create index sources_user_id_idx on public.sources (user_id);

alter table public.sources enable row level security;

create policy "Eigene Quellen lesen" on public.sources
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Eigene Quellen anlegen" on public.sources
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Eigene Quellen ändern" on public.sources
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Eigene Quellen löschen" on public.sources
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Welche Quellen eine Prüfung nutzt (der Text selbst wird bei jedem Aufruf frisch geladen)
alter table public.exam_sessions add column source_ids uuid[] not null default '{}';
