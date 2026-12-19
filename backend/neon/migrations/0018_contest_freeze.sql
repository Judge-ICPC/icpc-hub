-- نافذة تجميد ICPC: آخر freeze_minutes قبل نهاية المسابقة الترتيب
-- المعروض بيتحسب من التسليمات اللي قبل لحظة التجميد بس، والباقي
-- بيظهر كخلايا «? (N)» معلّقة لحد ما المسابقة تخلص (والـ Resolver
-- بيكشفهم واحدة واحدة بعد النهاية).
--
-- العمود موجود أصلًا من 0001_schema (افتراضي 60 وحد أقصى 1440)؛
-- الـ migration دي بتضيّق المدى لـ 0..180 وبتنزّل الافتراضي لـ 0
-- عشان أي insert مباشر (من غير freeze_minutes) مايجمّدش حاجة
-- بالغلط. طبقة التطبيق (adminContestSchema) لسه بتفرض 60 افتراضيًا
-- في إنشاء المسابقات من لوحة الأدمن.

alter table public.contests
  add column if not exists freeze_minutes integer not null default 0;

alter table public.contests
  alter column freeze_minutes set default 0;

-- أي قيمة قديمة برّه المدى الجديد تتثبّت على الحد قبل إضافة القيد،
-- وإلا الـ alter هيفشل على الداتابيز الحية.
update public.contests
set freeze_minutes = least(greatest(freeze_minutes, 0), 180)
where freeze_minutes < 0 or freeze_minutes > 180;

alter table public.contests
  drop constraint if exists contests_freeze_rng;

alter table public.contests
  add constraint contests_freeze_rng
  check (freeze_minutes >= 0 and freeze_minutes <= 180);
