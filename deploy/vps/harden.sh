#!/usr/bin/env bash
# تقوية الجهاز. يتشغّل مرة واحدة بعد التنصيب: sudo bash harden.sh
set -euo pipefail

echo "== تحديثات أمنية تلقائية"
apt-get update -qq
apt-get install -y -qq unattended-upgrades fail2ban ufw
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "== جدار ناري: 22 و80 و443 بس"
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status verbose

echo "== fail2ban لـ sshd"
cat > /etc/fail2ban/jail.d/sshd.local <<'JAIL'
[sshd]
enabled = true
maxretry = 5
findtime = 10m
bantime = 1h
JAIL
systemctl enable --now fail2ban

echo "== sshd: مفيش دخول بباسورد، مفيش root"
cat > /etc/ssh/sshd_config.d/99-icpc-hardening.conf <<'SSHD'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 4
X11Forwarding no
AllowAgentForwarding no
SSHD
sshd -t && systemctl reload ssh

echo "== إخفاء النسخ في رسالة الترحيب"
echo 'PrintMotd no' > /etc/ssh/sshd_config.d/98-motd.conf

echo "تم. اتأكد إنك داخل بمفتاح قبل ما تقفل الجلسة الحالية."
