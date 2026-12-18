-- ==========================================================================
-- least_privilege_app_role.sql — قالب (template) مش migration تلقائي
-- ==========================================================================
-- الهدف: مستخدم تشغيل مخصص للـ API بصلاحيات DML بس، منفصل عن مالك القاعدة
-- اللي بي跑 الـ migrations. كده لو حصل اختراق في التطبيق، المهاجم ما يقدرش
-- يعمل DDL (CREATE/ALTER/DROP) ولا يمس جداول تانية ولا يصعّد صلاحياته.
--
-- ⚠️ ما تشغّلش الملف ده زي ما هو: بدّل كلمة السر النائبة
--    CHANGE_ME_STRONG_RANDOM_PASSWORD بكلمة سر عشوائية قوية (أو ولّدها
--    من مدير أسرار وحقنها وقت التنفيذ). السكربت بيرفض يكمّل بال placeholder.
--
-- التنفيذ (بصلاحية مالك القاعدة / migrator، مرة واحدة لكل بيئة):
--   psql "$MIGRATOR_DATABASE_URL" -f backend/neon/least_privilege_app_role.sql
-- وبعدين حط بيانات الدور الجديد في env التطبيق:
--   DATABASE_URL=postgres://icpc_app_user:<password>@<host>/<db>?sslmode=require
--
-- ملحوظة Neon: الدور الجديد بيتنشأ على مستوى الـcluster وبيشوف كل
-- الـdatabases اللي نفس الـrole له CONNECT عليها — راجع الصلاحيات بعد الإنشاء
-- بـ \du و \db+ وقلّلها لو البيئة فيها قواعد تانية.
-- ==========================================================================

-- كلمة السر تيجي من متغير psql ‏app_pw‏ (ما تكتبش كلمة حقيقية هنا أبدًا):
--   psql "$MIGRATOR_DATABASE_URL" -v app_pw='<strong-random-password>' \
--     -f backend/neon/least_privilege_app_role.sql
-- من غير المتغير psql بيوقف بخطأ قبل التنفيذ — مفيش تنفيذ بالplaceholder.

-- الدور: LOGIN بس. من غير SUPERUSER ولا CREATEDB ولا CREATEROLE (الافتراضي
-- false في CREATE ROLE — مكتوبين صراحة عشان أي مراجع يشوف القصد).
create role icpc_app_user
  login
  password :'app_pw'
  nosuperuser
  nocreatedb
  nocreaterole
  noreplication
  nobypassrls;

-- CONNECT على قاعدة التطبيق الحالية بس (ديناميكي عشان القالب ما يعتمدش على اسم).
do $$
begin
  execute format('grant connect on database %I to icpc_app_user', current_database());
end $$;

-- استخدام الـschema من غير إنشاء كائنات فيها (DDL ممنوع أصلًا).
grant usage on schema public to icpc_app_user;
revoke create on schema public from icpc_app_user;

-- DML على جداول التطبيق الحالية، وEXECUTE على الدوال (rpc بتاعة الـ rate limits
-- مثلًا: rate_limit_hit/peek/clear)، وUSAGE+SELECT على الـsequences.
grant select, insert, update, delete on all tables in schema public to icpc_app_user;
grant execute on all functions in schema public to icpc_app_user;
grant usage, select on all sequences in schema public to icpc_app_user;

-- نفس المنح للجداول/الدوال/الـsequences اللي هتتنشأ مستقبلًا بنفس الدور
-- المنفّذ (المigrator) — ملحوظة: ALTER DEFAULT PRIVILEGES بيلزق في الدور
-- اللي بينفّذه، فلازم يتنفذ من نفس دور الـ migrations.
alter default privileges in schema public
  grant select, insert, update, delete on tables to icpc_app_user;
alter default privileges in schema public
  grant execute on functions to icpc_app_user;
alter default privileges in schema public
  grant usage, select on sequences to icpc_app_user;
