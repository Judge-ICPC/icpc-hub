-- ربط حساب Codeforces الموثّق (بدون كلمات مرور) بملف المستخدم.
create table if not exists public.user_cf_links (
  user_id        uuid primary key references public.users (id) on delete cascade,
  cf_handle      text not null,
  cf_rating      int,
  cf_max_rating  int,
  cf_rank        text,
  cf_avatar      text,
  verified_at    timestamptz not null default now()
);

create index if not exists user_cf_links_handle_idx
  on public.user_cf_links (lower(cf_handle));
