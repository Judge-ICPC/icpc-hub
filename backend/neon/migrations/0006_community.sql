-- نسخة Neon Postgres: نفس الجداول من غير RLS ومن غير auth schema الخاصة بـ Supabase.
-- الأمان مسؤولية طبقة الـ API (العميل مالوش وصول مباشر لقاعدة البيانات).

-- 0006_community.sql — وحدة المجتمع: نقاش على كل مسألة + لوحة إعلانات.
--
-- جدول واحد للاتنين لأن الشكل واحد: منشور له كاتب ونص ووقت. الفرق في `kind`:
--   question      سؤال على مسألة (problem_id مطلوب، parent_id فاضي)
--   reply         رد على سؤال (parent_id مطلوب)
--   announcement  إعلان عام في لوحة المجتمع (problem_id و parent_id فاضيين)
-- القيود دي في الداتابيز نفسها، مش في الكود بس، فأي مسار جديد بيمشي عليها.

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('question', 'reply', 'announcement')),
  problem_id uuid references public.problems (id) on delete cascade,
  parent_id uuid references public.posts (id) on delete cascade,
  author_id uuid not null references public.users (id) on delete cascade,
  title text,
  body text not null check (length(btrim(body)) between 2 and 4000),
  is_deleted boolean not null default false,
  edited_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_shape check (
    (kind = 'announcement' and problem_id is null and parent_id is null)
    or (kind = 'question' and problem_id is not null and parent_id is null)
    or (kind = 'reply' and problem_id is not null and parent_id is not null)
  )
);

-- النقاش بيتقرأ بالمسألة وبالترتيب الزمني، والإعلانات بالتاريخ.
create index if not exists posts_problem_idx on public.posts (problem_id, created_at desc);
create index if not exists posts_parent_idx on public.posts (parent_id, created_at);
create index if not exists posts_kind_idx on public.posts (kind, created_at desc);
create index if not exists posts_author_idx on public.posts (author_id, created_at desc);

