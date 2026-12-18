# تدوير الأسرار — قايمة تنفيذ مرقّمة

الخطة دي **تنفيذ** مش اقتراح: كل بند فيه مكان السر، مين بيستخدمه، إيه اللي
بيكسر لو اتغير من غير تنسيق، الأمر بالظبط، وإزاي تتأكد إنه نجح.

> **مفيش سر في الملف ده.** كل الأوامر بتقرا القيمة من لوحة المزوّد أو من
> `openssl rand` وقت التنفيذ. ممنوع لصق أي قيمة في الشات أو في commit.

## الترتيب الإلزامي

الترتيب مش عشوائي: بنبدأ بالأسرار اللي **مالهاش مستهلك تاني** (صفر تنسيق)،
ونخلص باللي بتقطع الجلسات والدخول (آخر حاجة، في وقت هادي).

| # | السر | ليه في الترتيب ده |
| --- | --- | --- |
| 1 | SSH keys | مفتاح جديد مالوش مستهلك |
| 2 | JUDGE_SWEEP_TOKEN / JUDGE_STATUS_TOKEN | مستهلك واحد، ومالهمش أثر على المستخدمين |
| 3 | RESEND_API_KEY | خدمة خارجية واحدة |
| 4 | GEMINI_API_KEY | خدمة خارجية واحدة |
| 5 | VERCEL_TOKEN (GitHub secret) | CI بس |
| 6 | CONTEST_CRON_TOKEN (+ CRON_SECRET) | لازم يتغيروا في مكانين مع بعض |
| 7 | JUDGE_SERVICE_TOKEN | لازم على الطرفين في نفس اللحظة |
| 8 | Neon DATABASE_URL | كل النسخ اللي بتقرا من Neon |
| 9 | Supabase service_role | icpc-hub-api بس |
| 10 | Supabase anon key | الفرونت — بيتطلب rebuild |
| 11 | JWT_SECRET | بيقطع كل الجلسات — وقت هادي |
| 12 | باسورد الأدمن + باسورد قاعدة Supabase | آخره، لأنه بيتطلب إبلاغ |

**مين لازم يعرف قبل أي تغيير:** معتز (صاحب الحسابات)، وأحمد (بيدمج وينشر —
أي متغير بيتغير على Vercel بيحتاج redeploy من عنده)، ومريم لو التغيير بيوقف
التسليم للطلبة.

## 1) مفاتيح SSH

```bash
ssh-keygen -t ed25519 -C "icpc-hub-vps-$(date +%Y%m)" -f ~/.ssh/icpc_hub_vps -N ""
ssh-copy-id -i ~/.ssh/icpc_hub_vps.pub deploy@<host>
```

يتأكد: `ssh -i ~/.ssh/icpc_hub_vps deploy@<host> 'echo ok'`، وبعدها بس تشيل
المفتاح القديم من `~/.ssh/authorized_keys`. سايب الاتنين شغالين أسبوع.

## 2) JUDGE_SWEEP_TOKEN و JUDGE_STATUS_TOKEN

```bash
NEW=$(openssl rand -hex 32)
# على Vercel (مشروع الـ API): Settings → Environment Variables → عدّل القيمة
# أو من CLI:
vercel env rm JUDGE_SWEEP_TOKEN production --yes
printf '%s' "$NEW" | vercel env add JUDGE_SWEEP_TOKEN production
```

يتأكد: `POST /api/internal/judge/sweep` بالتوكن الجديد بيرجع 200، والقديم 401.
**بيكسر لو:** أي crontab أو سكربت خارجي لسه شايل القيمة القديمة.

## 3) RESEND_API_KEY

Resend Dashboard → API Keys → Create، وبعد ما تتأكد إن الإرسال شغال امسح القديم.

```bash
vercel env rm RESEND_API_KEY production --yes
printf '%s' "<new>" | vercel env add RESEND_API_KEY production
```

يتأكد: تسجيل حساب تجريبي → رسالة التأكيد توصل.
**بيكسر لو:** `EMAIL_PROVIDER=resend` وهو المزوّد الفعلي — ساعتها التسجيل
وتعيين كلمة السر بيقفوا بصمت.

## 4) GEMINI_API_KEY

Google AI Studio → API keys → Create، بعدين نفس خطوة Vercel.

يتأكد: فتح تلميح على مسألة (`AI_REVIEW_ENABLED=1` في بيئة الاختبار).
**بيكسر لو:** التلميحات بتقع على نص ثابت — مش خطأ ظاهر للمستخدم.

## 5) VERCEL_TOKEN (GitHub Actions)

Vercel → Account Settings → Tokens → Create، وبعدين:

```bash
gh secret set VERCEL_TOKEN --repo Judge-ICPC/icpc-hub
gh secret set VERCEL_TOKEN --repo moatazsmohamed/icpc-hub
```

يتأكد: `workflow_dispatch` لـ`deploy.yml` ينجح.
**بيكسر لو:** النشر التلقائي على tags — الموقع بيفضل على النسخة القديمة من
غير أي خطأ ظاهر.

## 6) CONTEST_CRON_TOKEN + CRON_SECRET

الاتنين **نفس القيمة** (Vercel بيبعت `Authorization: Bearer <CRON_SECRET>`).

```bash
NEW=$(openssl rand -hex 32)
printf '%s' "$NEW" | vercel env add CRON_SECRET production
gh secret set CONTEST_CRON_TOKEN --repo Judge-ICPC/icpc-hub --body "$NEW"
```

يتأكد: `/api/contests/.../open` بالتوكن الجديد = 200، والقديم = 401.
**بيكسر لو:** واحد اتغير والتاني لأ — فتح المسابقات التلقائي بيقف.

## 7) JUDGE_SERVICE_TOKEN

لازم يتغير على **الطرفين في نفس اللحظة**: `/etc/icpc-hub/judge.env` على الـ
VPS و`api.env` بتاع الـ API.

```bash
NEW=$(openssl rand -hex 32)
sudo sed -i "s/^JUDGE_TOKEN=.*/JUDGE_TOKEN=$NEW/" /etc/icpc-hub/judge.env
sudo sed -i "s/^JUDGE_SERVICE_TOKEN=.*/JUDGE_SERVICE_TOKEN=$NEW/" /etc/icpc-hub/api.env
sudo systemctl restart icpc-judge icpc-api
```

يتأكد: تسليم حقيقي → `judge.finished` في اللوج.
**بيكسر لو:** الإنتاج على Judge0 العام (`JUDGE_BACKEND=judge0`) — التوكن مش
مستخدم أصلًا، فالتغيير آمن لكنه مش عاجل.

## 8) Neon DATABASE_URL

Neon Console → Project → Roles & Databases → Reset password، بعدين:

```bash
vercel env rm DATABASE_URL production --yes   # على المشروع اللي بيقرا من Neon
printf '%s' "postgres://user:<new>@<host>/<db>?sslmode=require" | vercel env add DATABASE_URL production
```

يتأكد: `/api/problems` = 200 و`/api/contests` فيها المسابقة الشغالة.
**بيكسر لو:** أكتر من مشروع بيقرا من نفس القاعدة وواحد منهم ماتحدّثش —
والموقع الحي بيرجع 500 لكل الطلبات.

## 9) Supabase service_role

Supabase → Project Settings → API → Roll `service_role`.

يتأكد: `icpc-hub-api` بيقرا ويكتب (تسجيل دخول + تسليم).
**بيكسر لو:** نسخة تانية من الـ API شايلة القديم.

## 10) Supabase anon key

بعد تدوير `service_role`، لو الـ`anon` اتغير: كل الفرونت محتاج **rebuild**
(القيمة بتتحرق في الباندل وقت البناء) — يعني redeploy مش restart.

## 11) JWT_SECRET

```bash
vercel env rm JWT_SECRET production --yes
printf '%s' "$(openssl rand -hex 48)" | vercel env add JWT_SECRET production
```

**الأثر:** كل المستخدمين بيتطردوا ويسجلوا دخول تاني. يتعمل في وقت مفيش
مسابقة شغالة، ويتقال للطلبة قبلها.

## 12) باسورد الأدمن + باسورد قاعدة Supabase

- باسورد الأدمن: من داخل التطبيق (Profile → change password) بحساب الأدمن —
  مش محتاج أي deploy.
- باسورد قاعدة Supabase: Settings → Database → Reset database password،
  وبيتطلب تحديث أي connection string بيستخدمها.

**آخر خطوة دايمًا:** بعد ما تخلص، شغّل `bash deploy/vps/verify.sh https://<host>`
+ تسجيل دخول + تسليم واحد. أي ✗ = رجّع القيمة القديمة فورًا (كل مزوّد بيسيب
القيمة القديمة شغالة لحد ما تمسحها بنفسك — فامسحها **بعد** التحقق مش قبله).
