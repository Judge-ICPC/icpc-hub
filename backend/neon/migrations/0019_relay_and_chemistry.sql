-- Wave 4: وضع 1-PC Team Relay + Team Chemistry Matcher.
--
-- الـ Relay بيحاكي انضباط كمبيوتر واحد في ICPC: كيبورد واحدة
-- بيتداولها أعضاء الفريق (holder واحد في أي لحظة)، وscratchpad
-- مشترك بقفل تفاؤلي (optimistic locking بالـ version)، وPC
-- utilization محسوب من أحداث التسليم (handoff/end durations).
-- جلسة واحدة نشطة لكل (مسابقة، فريق) — قيد فريد جزئي.
--
-- وTeam Chemistry: علامة opt-in صريحة على cf_accounts بتفتح
-- مشاركة ملف مهارات الـ pillars الأربعة فقط (handle/rating/rank).

alter table public.cf_accounts
  add column if not exists open_for_team boolean not null default false;

create table if not exists public.relay_sessions (
  id                    uuid primary key default gen_random_uuid(),
  contest_id            uuid not null references public.contests (id) on delete cascade,
  team_id               uuid not null references public.teams (id) on delete cascade,
  active_holder_user_id uuid not null references public.users (id),
  holder_since          timestamptz not null default now(),
  requested_by_user_id  uuid references public.users (id),
  requested_at          timestamptz,
  scratchpad            text not null default '',
  version               int not null default 1,
  status                text not null default 'active' check (status in ('active', 'ended')),
  created_at            timestamptz not null default now(),
  ended_at              timestamptz
);

-- جلسة Relay نشطة واحدة كحد أقصى لكل فريق في كل مسابقة.
create unique index if not exists relay_sessions_active_unique
  on public.relay_sessions (contest_id, team_id) where status = 'active';

create table if not exists public.relay_events (
  id               bigserial primary key,
  session_id       uuid not null references public.relay_sessions (id) on delete cascade,
  user_id          uuid not null references public.users (id),
  event_type       text not null check (event_type in ('start', 'request_keyboard', 'handoff', 'end')),
  target_user_id   uuid references public.users (id),
  duration_seconds int not null default 0,
  created_at       timestamptz not null default now()
);

create index if not exists relay_events_session_created_idx
  on public.relay_events (session_id, created_at asc);

-- أقل صلاحية: دور التطبيق (لو موجود) بياخد DML على الجداول الجديدة تلقائيًا.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'icpc_app_user') then
    grant select, insert, update, delete on table
      public.relay_sessions, public.relay_events
      to icpc_app_user;
    grant usage, select on all sequences in schema public to icpc_app_user;
  end if;
end $$;
