# قائمة مراجعة التسليم — JudgeCraft 2026 (ICPC Hub V2)

الهاكاثون: **JudgeCraft 2026 (Judge Hackathon 2026)** — مجتمع **BATU ICPC (DevSec)**، من **16 إلى 20 ديسمبر 2026**، أونلاين.

---

## 1. الريبو والتوافق مع القواعد

- [x] **الفرع الرئيسي نظيف (`main`)** ومحدّث مع `origin/main` بدون برانشات مهجورة.
- [x] **وثائق V2 والمعمارية محدّثة**: [`README.md`](../README.md) · [`docs/architecture.md`](architecture.md) · [`docs/security.md`](security.md).
- [x] **لا توجد أي أسرار أو ملفات محلية في Git**: `.env` و`.opencode/` متجاهلان في [`.gitignore`](../.gitignore).
- [ ] **تحديد نطاق شغل الهاكاثون بشفافية**: التأكد مع منظمي المسابقة من طريقة عرض الكوميتات والإضافات الجديدة في فترة `16–20 ديسمبر`.

## 2. البنية التحتية والنشر (Production)

- [x] **قاعدة البيانات Neon Postgres 18**: الميجريشنز من `0001_schema.sql` حتى `0015_user_cf_links.sql` مفعلة ومطبّقة على `DATABASE_URL`.
- [x] **الواجهة على Vercel (`https://icpc-hub.vercel.app`)**: SPA rewrites + رؤوس CSP و`X-Frame-Options` في [`frontend/vercel.json`](../frontend/vercel.json).
- [x] **الـ API على Vercel (`https://icpc-hub-api-tan.vercel.app`)**: متصل بـ Neon مع `TRUST_PROXY=1` و`ALLOWED_ORIGINS` مضبوط وOAuth لـ Google/GitHub مفعّل.
- [x] **كشف الحالة والبيانات الحقيقية**: الواجهة تعرض الأعداد الحقيقية من `/api/stats` وتمنع أي درجات أو نتائج وهمية عند الفشل.
- [ ] **ربط محرك التصحيح الذاتي على سيرفر Simafri (`46.105.38.83:22915`)**: السيرفر بمواصفات Ubuntu 24.04 (`1 vCPU / 2 GB RAM`) متاح بمجرد تفعيل مفتاح SSH في `/root/.ssh/authorized_keys` (يوصى بـ Judge0 بـ Cloudflare Tunnel عبر IPv6 أو Docker Sandbox).
- [ ] **(اختياري) ربط Memgraph Enterprise**: تفعيل `MEMGRAPH_URI` على نسخة مستضافة لتحويل جراف المعرفة إلى Cypher مباشر مع الإبقاء على Neon fallback.

## 3. المميزات والأمان (ICPC Hub V2)

- [x] **تحصين الأمان الكامل**: verified Neon TLS، حماية `.or()` SQLi، تدوير ذري لـ `refresh_tokens`، حدود `DbStore` (`coachLimiter`, `resourcesLimiter`, `reviewLimiter`)، عزل `Prompt Injection` في AI Coach، فحص `magic bytes` للصور، و`no-store` لـ Codeforces Auth Studio.
- [x] **الافتتاحية التفاعلية وحركات الهيرو**: Judge Verdict Pulse (`1.82s`) متزامن مع `BlurText` و`NumberTicker` وجولة مسرح العرض التلقائية (`5.2s`).
- [x] **مركز الأدوات وتكامل Codeforces (`/tools` و`/cf-postmortem`)**: Team Post-Mortem + What-If + خطة التدريب من البنك (`cfTrainingPlan`) + CF DNA Bridge + Zero-Trust Verification.
- [x] **حساب ديمو ومسابقات جاهزة**: تجهيز حساب طالب وحساب مدرب + مسابقة عامة بتوقيت مناسب وقت تسجيل الديمو.

## 4. التسليم والديمو (16–20 ديسمبر)

- [ ] **تسجيل فيديو الديمو (3–5 دقائق)** وفق [`docs/demo-script.md`](demo-script.md) واستعراض رحلة `Intro → Landing → CF Post-Mortem + Training Plan → Problem Bank / IDE → Coach Dashboard`.
- [ ] **رفع رابط الفيديو وتأكيد بيانات الفريق والأدوار** في نموذج التسليم الرسمي للهاكاثون.
- [ ] **اختبار القبول النهائي بعد آخر تعديل**:
  - `cd frontend && npm run lint && npm test && npm run build` (250/250 اختبار واجهة + 0 أخطاء lint).
  - `cd backend && npm test` وفحص `npm audit` (0 ثغرات معروفة).
  - `git diff --check` نظيف.
