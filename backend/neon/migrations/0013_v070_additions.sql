-- إضافات v0.7.0 على قاعدة بيانات Neon: مشاركة التسليمات مع الفريق + مسابقات الفرق + التحديات المباشرة.

alter table public.contests
  add column if not exists team_id uuid references public.teams (id) on delete cascade;

create index if not exists contests_team_idx on public.contests (team_id);

alter table public.submissions
  add column if not exists shared_with_team boolean not null default false;

alter table public.submissions
  add column if not exists shared_at timestamptz;

create table if not exists public.duels (
  id               uuid primary key default gen_random_uuid(),
  problem_id       uuid not null references public.problems (id) on delete cascade,
  host_id          uuid not null references public.users (id) on delete cascade,
  guest_id         uuid references public.users (id) on delete set null,
  status           text not null default 'waiting'
                   check (status in ('waiting', 'active', 'finished', 'cancelled', 'expired')),
  duration_seconds integer not null check (duration_seconds > 0),
  created_at       timestamptz not null default now(),
  started_at       timestamptz,
  ends_at          timestamptz,
  finished_at      timestamptz,
  winner_id        uuid references public.users (id) on delete set null,
  result           text,
  finished_reason  text
);

create index if not exists duels_status_created_idx on public.duels (status, created_at desc);
create index if not exists duels_host_idx on public.duels (host_id);
create index if not exists duels_guest_idx on public.duels (guest_id);
