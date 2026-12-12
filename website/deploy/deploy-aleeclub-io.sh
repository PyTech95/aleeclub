#!/usr/bin/env bash
# Puts the Alee Club website on https://aleeclub.io (+ www) and, optionally,
# the existing web app + admin on https://app.aleeclub.io.
#
# Safe for the other sites on this VPS:
#  - writes only /var/www/aleeclub-site and two NEW nginx files
#    (/etc/nginx/sites-available/aleeclub-site, aleeclub-app-io)
#  - never edits an existing nginx file
#  - reloads nginx only if `nginx -t` passes, otherwise removes its own files again
#
# Usage:  bash deploy-aleeclub-io.sh            (website only)
#         bash deploy-aleeclub-io.sh --with-app (website + app.aleeclub.io)
set -euo pipefail
DOMAIN=aleeclub.io
APP_DOMAIN=app.aleeclub.io
OLD_APP_DOMAIN=app.aleeclub.online
BRANCH=${BRANCH:-main}
SITE_DIR=/var/www/aleeclub-site
SITE_CONF=/etc/nginx/sites-available/aleeclub-site
APP_CONF=/etc/nginx/sites-available/aleeclub-app-io
VPS_IP=${VPS_IP:-$(curl -fsS4 https://api.ipify.org || hostname -I | awk '{print $1}')}
WITH_APP=0; [ "${1:-}" = "--with-app" ] && WITH_APP=1

need_dns() {
  local ip; ip=$(getent ahostsv4 "$1" | awk 'NR==1{print $1}')
  echo "  $1 -> ${ip:-not found}"
  [ "$ip" = "$VPS_IP" ] || { echo "STOP: $1 does not point to $VPS_IP yet. Set the DNS A record, wait 10-30 min, run again."; exit 1; }
}

echo "== 0. Packages (installs only what is missing)"
for p in nginx certbot rsync curl; do command -v $p >/dev/null || MISSING="${MISSING:-} $p"; done
if [ -n "${MISSING:-}" ]; then
  apt-get update -y
  apt-get install -y nginx certbot python3-certbot-nginx rsync curl
fi
dpkg -s python3-certbot-nginx >/dev/null 2>&1 || apt-get install -y python3-certbot-nginx
systemctl enable --now nginx

echo "== 1. DNS check (this server: $VPS_IP)"
need_dns $DOMAIN; need_dns www.$DOMAIN
[ $WITH_APP = 1 ] && need_dns $APP_DOMAIN

echo "== 2. Download website from GitHub ($BRANCH)"
tmp=$(mktemp -d)
curl -fsSL "https://codeload.github.com/PyTech95/aleeclub/tar.gz/refs/heads/$BRANCH" | tar -xz -C "$tmp"
src=$(ls -d "$tmp"/aleeclub-*/website)
[ -f "$src/index.html" ] || { echo "STOP: website folder not found on branch $BRANCH"; exit 1; }
[ -d "$SITE_DIR" ] && cp -a "$SITE_DIR" "$SITE_DIR.bak-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$SITE_DIR"
rsync -a --delete --exclude deploy "$src/" "$SITE_DIR/"
chown -R www-data:www-data "$SITE_DIR" 2>/dev/null || true

echo "== 3. nginx: new files only"
NEW_FILES=()
if [ ! -f "$SITE_CONF" ]; then
  sed "s/SITE_DOMAIN/$DOMAIN/g" "$src/deploy/nginx-aleeclub-site.conf" > "$SITE_CONF"
  ln -sf "$SITE_CONF" /etc/nginx/sites-enabled/aleeclub-site
  NEW_FILES+=("$SITE_CONF" /etc/nginx/sites-enabled/aleeclub-site)
else
  echo "  $SITE_CONF already exists, kept as is (files updated only)"
fi

if [ $WITH_APP = 1 ] && [ ! -f "$APP_CONF" ]; then
  # Serve the SAME built web app that app.aleeclub.online serves today.
  APP_ROOT=$(grep -rl "server_name[^;]*$OLD_APP_DOMAIN" /etc/nginx/sites-enabled/ | head -1 | xargs -r awk '/^\s*root /{gsub(";","",$2); print $2; exit}')
  [ -n "$APP_ROOT" ] && [ -f "$APP_ROOT/index.html" ] || { echo "STOP: could not find the web app folder for $OLD_APP_DOMAIN"; exit 1; }
  echo "  web app folder: $APP_ROOT"
  cat > "$APP_CONF" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $APP_DOMAIN;
    root $APP_ROOT;
    index index.html;
    location / { try_files \$uri \$uri.html \$uri/ /index.html; }
}
NGINX
  ln -sf "$APP_CONF" /etc/nginx/sites-enabled/aleeclub-app-io
  NEW_FILES+=("$APP_CONF" /etc/nginx/sites-enabled/aleeclub-app-io)
fi

if ! nginx -t; then
  echo "STOP: nginx test failed. Removing only the files this script added; other sites untouched."
  rm -f "${NEW_FILES[@]}"
  exit 1
fi
systemctl reload nginx

echo "== 4. HTTPS (certbot)"
CERT_DOMAINS=(-d $DOMAIN -d www.$DOMAIN)
certbot --nginx --non-interactive --agree-tos --register-unsafely-without-email --redirect --cert-name $DOMAIN "${CERT_DOMAINS[@]}" || certbot --nginx --redirect --cert-name $DOMAIN "${CERT_DOMAINS[@]}"
if [ $WITH_APP = 1 ]; then
  certbot --nginx --non-interactive --agree-tos --register-unsafely-without-email --redirect --cert-name $APP_DOMAIN -d $APP_DOMAIN || certbot --nginx --redirect --cert-name $APP_DOMAIN -d $APP_DOMAIN
fi

rm -rf "$tmp"
echo
echo "DONE: https://$DOMAIN"
[ $WITH_APP = 1 ] && echo "DONE: https://$APP_DOMAIN"
echo "Next: add https://$DOMAIN,https://www.$DOMAIN${WITH_APP:+,https://$APP_DOMAIN} to ALLOWED_ORIGINS in the backend .env and restart aleeclub.service."
