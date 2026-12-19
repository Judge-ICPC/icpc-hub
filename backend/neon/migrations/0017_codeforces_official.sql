-- Codeforces الرسمي: حساب موثّق + تحديات تحقق + أرشيف تسليمات للمزامنة.
-- منفصل عن user_cf_links القديم (0015) اللي لسه شغال على /api/cf — ده المصدر
-- الرسمي الجديد الموثّق بتسليم CE فعلًا على مسألة 4A.

create table if not exists public.cf_accounts (
  user_id             uuid primary key references public.users (id) on delete cascade,
  handle              text not null,
  handle_lower        text not null unique,
  verified_at         timestamptz,
  rating              int,
  max_rating          int,
  rank                text,
  max_rank            text,
  avatar_url          text,
  last_synced_at      timestamptz,
  last_submission_id  bigint not null default 0,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.cf_verifications (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references public.users (id) on delete cascade,
  handle               text not null,
  challenge_contest_id int not null default 4,
  challenge_index      text not null default 'A',
  expected_verdict     text not null default 'COMPILATION_ERROR',
  started_at           timestamptz not null,
  expires_at           timestamptz not null,
  consumed_at          timestamptz
);

create index if not exists cf_verifications_user_idx
  on public.cf_verifications (user_id, expires_at);
create index if not exists cf_verifications_pending_idx
  on public.cf_verifications (user_id) where consumed_at is null;

create table if not exists public.cf_submissions (
  user_id               uuid not null references public.users (id) on delete cascade,
  cf_submission_id      bigint not null,
  contest_id            int,
  problem_index         text not null,
  problem_name          text not null,
  problem_rating        int,
  tags                  text[] not null default '{}',
  verdict               text not null,
  passed_test_count     int not null default 0,
  programming_language  text,
  time_consumed_ms      int,
  memory_consumed_bytes bigint,
  participant_type      text,
  creation_time_seconds bigint not null,
  primary key (user_id, cf_submission_id)
);

create index if not exists cf_submissions_contest_idx
  on public.cf_submissions (user_id, contest_id, problem_index);
create index if not exists cf_submissions_recent_idx
  on public.cf_submissions (user_id, creation_time_seconds desc);

-- أقل صلاحية: دور التطبيق (لو موجود) بياخد DML على الجداول الجديدة تلقائيًا.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'icpc_app_user') then
    grant select, insert, update, delete on table
      public.cf_accounts, public.cf_verifications, public.cf_submissions
      to icpc_app_user;
    grant usage, select on all sequences in schema public to icpc_app_user;
  end if;
end $$;
