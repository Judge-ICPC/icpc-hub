# المساهمة في ICPC Hub

شكرًا إنك بتشتغل معانا. الملف ده قصير عن قصد: القواعد اللي بتحمي الشغل، والخطوات اللي تتأكد بيها إنك مش كسرت حاجة.

## 1) فين تشتغل

- شغل الفرونت اند على برانشات من `dev/frontend`، مش عليه مباشرة.
- تسمية البرانش: `feat/web-<الوصف>` أو `fix/web-<الوصف>` — مثال: `feat/web-contest-timer`.
- `main` و`dev/frontend` محميين: مفيش push مباشر، والتغيير بيدخل بـ Pull Request بس.
- رسالة الـ commit بنفس نمط الريبو: `feat(web): ...` / `fix(web): ...`.

## 2) قبل ما تعمل push

```bash
npm ci
npm test          # اختبارات الواجهة
npm run build     # لازم يعدي قبل أي PR
```

ولو لمست حاجة برّه الواجهة (وده محتاج اتفاق مسبق):

```bash
cd backend && npm ci && npm test
cd supabase/tests && npm ci && npm test
```

نفس الأوامر بتشتغل لوحدها على كل PR في GitHub Actions، والدمج بيتقفل لو أي واحد فيهم فشل.

## 3) حاجات متلمسهاش من غير سؤال

دي قلب المنصة، وأي تغيير فيها من غير تنسيق بيكسر شغل تاني:

| المسار | إيه ده |
| --- | --- |
| `backend/data/problems/*.json` | بنك المسائل (ملفات JSON مولّدة، 13 ميجا) |
| `backend/tools/bank/**` | خط إنتاج البنك والدفعات وحراس الحدود والترجمة |
| `backend/supabase/migrations/**` | سكيما الداتابيز و RLS |
| `backend/src/**` | الـ API وكل العقود اللي الواجهة بتقرا منها |
| `frontend/src/lib/endpoints.js` | أسماء وعقود نداءات الـ API |
| `security/**` | التصحيح وتشغيل الكود |

- محتاج حقل جديد من الـ API أو تعديل في شكل الرد؟ اطلبه الأول، وبعدها بنضيفه في PR لوحده أو مع بعض.
- أي PR بيلمس المسارات دي بيفتحه معتز للمراجعة تلقائيًا (شوف `.github/CODEOWNERS`).

## 4) ممنوع أي سر في الكود

- مفيش مفتاح ولا باسورد ولا توكن في الكود ولا في الـ commits، ولا `.env` مرفوع.
- أي متغير بيبدأ بـ `VITE_` بيطلع في كود المتصفح: عنوان الـ API بس هو اللي بيتحط هناك.
- حطيت سر بالغلط؟ غيّره فورًا — مسحه بـ commit مش كفاية، بيفضل في تاريخ الريبو.

## 5) العربي و RTL

- العربي هو لغة المصدر. أي نص جديد بيتكتب جوّه `t('...')`، ولازم يتضاف له مقابل إنجليزي في `frontend/src/i18n/dict/`. فيه اختبار (`i18n-coverage`) بيفشل لو نسيت.
- الاتجاه بيتقلب تلقائيًا (`rtl` للعربي و`ltr` للإنجليزي) — متحطش `dir` ثابت على الصفحة.
- استخدم خصائص CSS المنطقية: `margin-inline-start` بدل `margin-left`، و`padding-inline` بدل `padding-left/right`، و`text-align: start`.
- الكود والأرقام والمدخلات تفضل LTR: أي `<pre>` أو `<code>` أو input بيتكتب فيه كود ياخد `dir="ltr"`.
- الخطوط: Cairo للعربي و Inter للاتيني (معرّفين في `frontend/src/styles/fonts.css`) — متحطش `font-family` من برّه.
- جرّب الصفحة باللغتين قبل ما تفتح الـ PR (زرار اللغة في الهيدر).

## 6) الـ Pull Request

- PR صغير على قد حاجة واحدة، ووصفه يقول: إيه اللي اتغير، وإزاي جربته.
- كود الواجهة كله في `src/pages`, `frontend/src/components`, `src/lib`, `src/styles`, `public/`.
- الـ PR على `dev/frontend`، ولما يستقر بيتنقل لـ `main`.
- البنك والـ migrations والـ API مش جزء من شغل الفرونت اند: لو لقيت نفسك بتعدل فيهم، وقف واسأل.

## English summary

Frontend work goes on branches off `dev/frontend` (`feat/web-*`, `fix/web-*`); `main` and `dev/frontend` only take pull requests. Run `npm ci && npm test && npm run build` before pushing; the same checks run in CI and must pass. Do not edit `backend/data/problems/*.json`, `backend/tools/bank/**`, `backend/supabase/migrations/**`, `backend/src/**`, `frontend/src/lib/endpoints.js` or `security/**` without asking first — CODEOWNERS requests review on those paths. No secrets in the repo (`VITE_*` values are public in the browser). Arabic is the source language: every new string goes through `t('...')` with an English entry in `frontend/src/i18n/dict/`, use logical CSS properties so both directions work, keep code and numbers LTR, and check both languages before opening a PR.
