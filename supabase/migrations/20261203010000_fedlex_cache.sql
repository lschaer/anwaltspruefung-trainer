-- Zwischenspeicher für Artikeltexte aus fedlex.admin.ch (nur die Edge Function schreibt/liest mit dem Service-Schlüssel)
create table public.fedlex_laws (
  law text primary key,
  sr text not null,
  version date not null,
  checked_at timestamptz not null default now()
);

create table public.fedlex_articles (
  law text not null references public.fedlex_laws (law) on delete cascade deferrable initially deferred,
  art text not null,
  text text not null,
  abs text[] not null default '{}',
  repealed boolean not null default false,
  primary key (law, art)
);

alter table public.fedlex_laws enable row level security;
alter table public.fedlex_articles enable row level security;
-- Keine Policies: Zugriff nur mit dem Service-Schlüssel (umgeht RLS)
