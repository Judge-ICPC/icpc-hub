-- نسخة Neon Postgres: نفس الجداول من غير RLS ومن غير auth schema الخاصة بـ Supabase.
-- الأمان مسؤولية طبقة الـ API (العميل مالوش وصول مباشر لقاعدة البيانات).

-- جداول المصادقة الخاصة بينا بدل Supabase Auth.
create table if not exists public.refresh_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists refresh_tokens_user_idx on public.refresh_tokens (user_id);

create table if not exists public.auth_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  purpose     text not null check (purpose in ('confirm_email', 'reset_password')),
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists auth_tokens_user_idx on public.auth_tokens (user_id, purpose);
