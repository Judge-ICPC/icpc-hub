# Runbook الـ VPS — اللي جاهز، واللي محتاج صلاحية

`docs/vps-plan.md` بيشرح **ليه** الـ API والـ judge على نفس الجهاز و**إيه**
اللي بيتغير. الملف ده هو **التنفيذ**: أوامر جاهزة، ومفتاح واحد لكل خطوة،
وإيه اللي يتعمل لو حصلت مشكلة.

الملفات الجاهزة في الريبو: `deploy/vps/install.sh` · `harden.sh` ·
`verify.sh` · `icpc-api.service` · `nginx-icpc-hub.conf`.

## 0) تقسيم المسؤولية

| الخطوة | مين |
| --- | --- |
| توليد مفتاح SSH وتجهيز `~/.ssh/config` | أي حد عنده الجهاز (جاهز تحت) |
| فتح الجهاز من المزوّد (Simafri) واستلام IP | **محتاج صلاحية المنظمين** |
| DNS: `api.<domain>` → IP | **محتاج صلاحية الدومين** |
| تشغيل `install.sh` و`harden.sh` | أي حد داخل بالـ SSH |
| `DATABASE_URL` (Neon) و`ALLOWED_ORIGINS` | **محتاج صلاحية على Vercel/Neon** |
| `certbot` (شهادة TLS) | أي حد داخل بالـ SSH، بشرط الـ DNS يكون خلص |
| تحويل `JUDGE_BACKEND` للإنتاج | **محتاج صلاحية على Vercel** |

## 1) مفتاح SSH (يتعمل من أي جهاز، مش محتاج صلاحية)

```bash
ssh-keygen -t ed25519 -C "icpc-hub-vps" -f ~/.ssh/icpc_hub_vps -N ""
cat ~/.ssh/icpc_hub_vps.pub      # المفتاح العام — ده اللي بيتحط على السيرفر
```

`~/.ssh/config`:

```
Host icpc-vps
  HostName <IP أو api.<domain>>
  User deploy
  IdentityFile ~/.ssh/icpc_hub_vps
  IdentitiesOnly yes
  ServerAliveInterval 30
```

المفتاح الخاص (`~/.ssh/icpc_hub_vps`) **مايتنسخش في الشات ولا في الريبو**.
نسخة احتياطية مشفّرة في الخزنة، ومفتاح تاني (break-glass) بيتحط على السيرفر
ومش بيتستخدم في اليوم العادي.

## 2) توليد أسرار الجهاز

```bash
openssl rand -hex 48   # JWT_SECRET
openssl rand -hex 32   # JUDGE_SERVICE_TOKEN
openssl rand -hex 32   # JUDGE_SWEEP_TOKEN
```

`install.sh` بيعملها لوحده أول مرة ويكتبها في `/etc/icpc-hub/api.env`
بصلاحية `600 root:root`. **`DATABASE_URL` مايتكتبش في السكربت** — بيتحط
يدويًا عشان مايفضلش في تاريخ الشل.

## 3) التنصيب

```bash
sudo REPO_DIR=/opt/icpc-hub-src bash deploy/vps/install.sh api.<domain>
sudo nano /etc/icpc-hub/api.env        # DATABASE_URL + ALLOWED_ORIGINS
sudo systemctl start icpc-api
sudo journalctl -u icpc-api -n 30      # لازم تشوف server.started
sudo certbot --nginx -d api.<domain>
sudo bash deploy/vps/harden.sh
bash deploy/vps/verify.sh https://api.<domain>
```

`verify.sh` بيفحص: `healthz` = 200، `features` فيها `judging_enabled`،
`/api/contests` و`/api/problems` = 200، `/api/admin/stats` = **401**،
وHTTP بيرجع 301 لـ HTTPS. أي ✗ معناه وقفة.

## 4) التحقق اليدوي بعد التنصيب

| الفحص | المتوقع |
| --- | --- |
| تسجيل دخول من الواجهة | 200، والجلسة بتفضل بعد refresh |
| تسليم حل صح | verdict نهائي (`accepted`) مش `pending` |
| `journalctl -u icpc-api \| grep judge.finished` | فيه `backend` الصح |
| `ss -ltnp \| grep 8787` | `127.0.0.1:8787` بس، مش `0.0.0.0` |
| `curl http://<IP>:8787/healthz` من برّه | مرفوض (connection refused) |

آخر سطر مهم: لو المنفذ مفتوح على `0.0.0.0`، أي حد بيتخطى nginx ويكتب
`X-Forwarded-For` بنفسه — وده اللي `TRUST_PROXY=1` بيعتمد على إنه مش بيحصل.

## 5) لو حصلت مشكلة (الرجوع)

| العرض | السبب الغالب | التصرف |
| --- | --- | --- |
| `verify.sh`: healthz ✗ | `DATABASE_URL` غلط أو Neon مقفول | `journalctl -u icpc-api -n 50`، صحّح المتغير، `systemctl restart icpc-api` |
| كل الطلبات 400 `https_required` | `TRUST_PROXY=0` والجهاز ورا nginx | خليها `1` وأعد التشغيل |
| 429 لكل الناس | `TRUST_PROXY` رقم أكبر من الحقيقة | رجّعها `1` |
| التسليمات بتفضل `pending` | `JUDGE_BACKEND=judge0` والخدمة العامة واقعة | مؤقتًا `JUDGE_BACKEND=judge0` + `JUDGE0_ALLOW_HIDDEN_TESTS=1`، وبعدين ارجع للـ VPS |
| الموقع كله واقف | مشكلة في الجهاز نفسه | رجّع الواجهة على الـ API القديم من Vercel (تغيير `VITE_API_URL` + redeploy) — الرجوع ثانية واحدة |

**قاعدة:** أي تغيير في `JUDGE_BACKEND` أو `VITE_API_URL` بيتم من Vercel،
والرجوع بتغيير المتغير وإعادة النشر — مفيش حاجة في الداتابيز بتتغير.

## 6) تشغيل يومي

- **الطابور في الذاكرة:** إعادة تشغيل الـ API بتسيب صفوف `pending` مكانها.
  الحل: `POST /api/internal/judge/sweep` بـ`JUDGE_SWEEP_TOKEN`، أو crontab
  كل دقيقة على الجهاز.
- **التحديث:** `git -C /opt/icpc-hub-src pull && docker build -t icpc-hub-api:local /opt/icpc-hub-src/backend && systemctl restart icpc-api`.
- **النسخ:** قاعدة البيانات على Neon مش على الجهاز، فالنسخ بتتعمل من Neon
  مش من الـ VPS.
- **اللوج:** `journalctl -u icpc-api -f` — فيه `request_id` لكل طلب.
