# حالة النشر — إيه اللي بيوصل للناس فعلًا

آخر تحقق: **١٦ ديسمبر ٢٠٢٦، ٢٣:٣٠ EET** (الكوميت `326bd79` على `main`).

الملف ده مش خطة نشر — ده سجل للحالة الفعلية اللي اتقاست من بره، عشان أي حد
ياخد قراره وهو شايف الحقيقة مش الافتراض.

## الخلاصة في سطرين

الدمج على `main` شغال والـCI أخضر، **بس مفيش نشر تلقائي**: الواجهة والـAPI
اللي على النت مش متحدّثين بآخر `main`، ومحدش في الريبو يقدر ينشر لوحده.

## اللي اتقاس

| الحاجة | الحالة |
| --- | --- |
| `main` | `326bd79` — CI أخضر (API / Web / Bank / Neon) |
| الواجهة `icpc-hub.vercel.app` | شغالة، بس الباندل `index-B1Dtum40.js` — يعني آخر نشرة قبل دمج إصلاحات ١٦ ديسمبر |
| API فيرسال `icpc-hub-api-tan.vercel.app` | شغال، و`/api/features` **مفيهوش** `email_confirmation` (اتضاف في `0e1ad1b`) |
| API Northflank `p01--icpc-hub-api--ycqzd97pn9fs.code.run` | شغال و`/healthz` تمام، ونفس الحكاية: `email_confirmation` مش موجود |
| `GET /api/contests/judge-hackathon-2026/feed` | لسه بيرد `frozen: true` (الباج اللي اتصلح في `0e1ad1b`) |
| workflow `Deploy` | **عمره ما اشتغل ولا مرة** (صفر runs) |
| secret `VERCEL_TOKEN` في الريبو | **مش موجود** (`total_count: 0`) |
| tags | موجودة لحد `v0.6.1`، والـworkflow بيتفعّل على `v*` بس |

## يعني إيه

1. `deploy.yml` محتاج secret اسمه `VERCEL_TOKEN` في إعدادات الريبو
   (Settings → Secrets and variables → Actions). من غيره أي `tag` هيشغّل
   الـworkflow ويفشل عند `vercel pull`.
2. مشاريع فيرسال بتاعة المنظمة (`icpc-hub.vercel.app` والـAPI) **مش على أي
   حساب فيرسال معانا توكن ليه** — فمش قادرين ننشرها من هنا.
3. الـAPI بقى له نسختين شغالين: واحدة على فيرسال وواحدة على Northflank
   (`backend/Dockerfile`). الواجهة اللي على النت لسه بتكلّم نسخة فيرسال
   (`connect-src` في الـCSP فيها `icpc-hub-api-tan.vercel.app`). لازم قرار
   واحد: مين النسخة الرسمية، والتانية تتقفل أو تتشال من الـCSP.

## إزاي أي حد يتأكد بنفسه

```bash
# 1) هل الـAPI الجديد وصل؟
curl -s https://icpc-hub-api-tan.vercel.app/api/features | grep email_confirmation
curl -s https://p01--icpc-hub-api--ycqzd97pn9fs.code.run/api/features | grep email_confirmation

# 2) هل باج الـfeed اتصلح؟
curl -s https://icpc-hub-api-tan.vercel.app/api/contests/judge-hackathon-2026/feed

# 3) إيه اللي على الواجهة دلوقتي؟
curl -s https://icpc-hub.vercel.app/ | grep -o 'index-[A-Za-z0-9_-]*\.js'
```

## اللي محتاج يتحصل عشان النشر يرجع يشتغل

- **حد عنده صلاحية على مشروع فيرسال الواجهة**: إما يحط `VERCEL_TOKEN` في
  secrets الريبو (توكن من نفس الحساب/التيم اللي شايل المشروع) ويعمل
  `git tag v0.6.2 && git push --tags`، أو ينشر يدوي من `frontend/`.
- **حد عنده صلاحية على Northflank**: يعمل redeploy للخدمة من `main`
  (الـDockerfile في `backend/`)، ويتأكد إن `JUDGE_BACKEND` و`DATABASE_URL`
  و`JWT_SECRET` متظبطين على نفس قاعدة بيانات المنظمة.
- **قرار واحد**: نسخة الـAPI الرسمية فيرسال ولا Northflank؟ لحد ما يتقرر،
  الـCSP في `frontend/vercel.json` لازم تشاور على اللي شغال فعلًا.
