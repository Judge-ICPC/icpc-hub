#!/usr/bin/env bash
# تنصيب الـ API على VPS نضيف (Ubuntu 22.04/24.04).
# الاستخدام: sudo bash install.sh <api-hostname>
#
# السكربت idempotent: تقدر تشغّله تاني لو حصل قطع في النص.
# اللي بيعمله: مستخدم نظام، Docker، بناء الصورة، مجلدات، systemd، nginx.
# اللي **مش** بيعمله: مابيلمسش قاعدة البيانات ومابيشغّلش migrations — دول
# بيحتاجوا DATABASE_URL، والخطوة دي بتتعمل بعد ما تحط الملف (شوف vps-runbook.md).
set -euo pipefail

API_HOST="${1:?استخدم: sudo bash install.sh api.example.com}"
REPO_DIR="${REPO_DIR:-/opt/icpc-hub-src}"
APP_DIR=/opt/icpc-hub
CONF_DIR=/etc/icpc-hub

echo "== 1/7 حزم أساسية"
apt-get update -qq
apt-get install -y -qq git curl ca-certificates nginx certbot python3-certbot-nginx

echo "== 2/7 Docker (لو مش موجود)"
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "== 3/7 مستخدم ومجلدات"
id -u icpc-api >/dev/null 2>&1 || adduser --system --group --home "$APP_DIR" --shell /usr/sbin/nologin icpc-api
mkdir -p "$CONF_DIR" /var/lib/icpc-hub
chown -R icpc-api:icpc-api /var/lib/icpc-hub
chmod 750 "$CONF_DIR"

echo "== 4/7 الكود"
if [ -d "$REPO_DIR/.git" ]; then
  git -C "$REPO_DIR" fetch --all --prune
  git -C "$REPO_DIR" reset --hard origin/main
else
  git clone https://github.com/Judge-ICPC/icpc-hub "$REPO_DIR"
fi

echo "== 5/7 بناء الصورة"
docker build -t icpc-hub-api:local "$REPO_DIR/backend"

echo "== 6/7 ملف الإعدادات (لو مش موجود)"
if [ ! -f "$CONF_DIR/api.env" ]; then
  JWT=$(openssl rand -hex 48)
  JUDGE_TOKEN=$(openssl rand -hex 32)
  SWEEP=$(openssl rand -hex 32)
  cat > "$CONF_DIR/api.env" <<ENV
NODE_ENV=production
PORT=8787
HOST=127.0.0.1
TRUST_PROXY=1
ALLOWED_ORIGINS=https://icpc-hub.vercel.app
JWT_SECRET=$JWT
JUDGE_BACKEND=judge0
JUDGE_SERVICE_TOKEN=$JUDGE_TOKEN
JUDGE_SWEEP_TOKEN=$SWEEP
AI_REVIEW_ENABLED=0
ENV
  # DATABASE_URL بيتحط يدويًا — مابيتكتبش هنا عشان مايفضلش في تاريخ الشل.
  echo "   ⚠️  حط DATABASE_URL في $CONF_DIR/api.env قبل التشغيل"
  chmod 600 "$CONF_DIR/api.env"
  chown root:root "$CONF_DIR/api.env"
else
  echo "   موجود بالفعل — سايبه زي ما هو"
fi

echo "== 7/7 systemd + nginx"
install -m 644 "$REPO_DIR/deploy/vps/icpc-api.service" /etc/systemd/system/icpc-api.service
systemctl daemon-reload
systemctl enable icpc-api

install -m 644 "$REPO_DIR/deploy/vps/nginx-icpc-hub.conf" /etc/nginx/sites-available/icpc-hub
sed -i "s/api\.example\.com/$API_HOST/g" /etc/nginx/sites-available/icpc-hub
ln -sf /etc/nginx/sites-available/icpc-hub /etc/nginx/sites-enabled/icpc-hub
nginx -t
systemctl reload nginx

cat <<DONE

خلص التنصيب. الخطوات اللي باقية (بالترتيب):
  1) sudo nano $CONF_DIR/api.env        # حط DATABASE_URL (Neon) وALLOWED_ORIGINS
  2) sudo systemctl start icpc-api
  3) sudo certbot --nginx -d $API_HOST
  4) sudo bash deploy/vps/harden.sh
  5) bash deploy/vps/verify.sh https://$API_HOST
DONE
