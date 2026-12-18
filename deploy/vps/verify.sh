#!/usr/bin/env bash
# فحص بعد التنصيب. الاستخدام: bash verify.sh https://api.example.com
set -uo pipefail
BASE="${1:?استخدم: bash verify.sh https://api.example.com}"
fail=0
chk() { # الاسم، الأمر، المتوقع
  local name="$1" got="$2" want="$3"
  if [ "$got" = "$want" ]; then echo "  ✓ $name ($got)"; else echo "  ✗ $name — متوقع $want، طلع $got"; fail=1; fi
}
echo "== فحص $BASE"
chk "healthz"        "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/healthz")" 200
chk "features"       "$(curl -s "$BASE/api/features" | grep -c 'judging_enabled')" 1
chk "contests"       "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/contests")" 200
chk "problems"       "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/problems?limit=1")" 200
chk "admin محمي"     "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/admin/stats")" 401
chk "HTTPS إجباري"   "$(curl -s -o /dev/null -w '%{http_code}' "http://${BASE#https://}/healthz")" 301
echo
[ "$fail" -eq 0 ] && echo "كله تمام." || { echo "فيه فحص فشل — شوف فوق."; exit 1; }
