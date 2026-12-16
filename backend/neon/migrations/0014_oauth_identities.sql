-- ربط حسابات OAuth (Google / GitHub) بالمستخدمين، بالإضافة إلى دعم كود استبدال الجلسة لمرة واحدة.

create table if not exists public.user_identities (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.users (id) on delete cascade,
  provider         text not null check (provider in ('google', 'github')),
  provider_user_id text not null,
  email            text,
  created_at       timestamptz not null default now()
);

create unique index if not exists user_identities_provider_uid_key
  on public.user_identities (provider, provider_user_id);

create index if not exists user_identities_user_idx
  on public.user_identities (user_id);

alter table public.auth_tokens drop constraint if exists auth_tokens_purpose_check;
alter table public.auth_tokens
  add constraint auth_tokens_purpose_check
  check (purpose in ('confirm_email', 'reset_password', 'oauth_exchange'));
