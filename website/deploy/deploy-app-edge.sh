#!/usr/bin/env bash
# Builds the Expo web app + admin and serves it at https://app.aleeclub.io on a VPS
# whose ports 80/443 belong to the shared "edge" Caddy container.
# Other sites are untouched: own container "aleeclub-app", one appended Caddy block
# (backup kept, restored if Caddy rejects it).
# Usage: bash deploy-app-edge.sh [branch]
set -euo pipefail
BRANCH=${1:-main}
DIR=/docker/aleeclub-app
CADDYFILE=${CADDYFILE:-/docker/farmerfoods/deploy/edge/Caddyfile}
EDGE=${EDGE:-edge-caddy-1}
APP_DOMAIN=${APP_DOMAIN:-app.aleeclub.io}
# The app calls its own domain; nginx forwards /api/ to the real API server
# (same-origin, so the API server needs no CORS change).
API_UPSTREAM=${API_UPSTREAM:-api.aleeclub.online}
API_URL=${API_URL:-https://$APP_DOMAIN}
GOOGLE_WEB_CLIENT_ID=${GOOGLE_WEB_CLIENT_ID:-381580055497-rot4q5b0vbpc7v59vbvu6tj2mkju41tp.apps.googleusercontent.com}

echo "== 1. Download code ($BRANCH)"
mkdir -p "$DIR"; cd "$DIR"
rm -rf src && mkdir src
curl -fsSL "https://codeload.github.com/PyTech95/aleeclub/tar.gz/refs/heads/$BRANCH" | tar -xz -C src --strip-components=1

echo "== 2. Build web app (node container, takes a few minutes)"
docker run --rm -v "$DIR/src/frontend:/app" -w /app \
  -e EXPO_PUBLIC_BACKEND_URL="$API_URL" \
  -e EXPO_PUBLIC_WEB_URL="https://$APP_DOMAIN" \
  -e EXPO_PUBLIC_DELETE_ACCOUNT_URL="https://$APP_DOMAIN/delete-account" \
  -e EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID="$GOOGLE_WEB_CLIENT_ID" \
  -e CI=1 node:20 sh -c "corepack enable >/dev/null 2>&1 || true; yarn install --frozen-lockfile --network-timeout 600000 && npx expo export --platform web --output-dir dist"
[ -f src/frontend/dist/index.html ] || { echo "STOP: build failed"; exit 1; }
rm -rf html.old; [ -d html ] && mv html html.old
mv src/frontend/dist html
rm -rf src
cat > site.conf <<NGX
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;
    absolute_redirect off;
    client_max_body_size 30m;
    location /api/ {
        proxy_pass https://$API_UPSTREAM;
        proxy_ssl_server_name on;
        proxy_set_header Host $API_UPSTREAM;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 120s;
    }
    location /_expo/ { expires 30d; add_header Cache-Control "public, immutable"; try_files \$uri =404; }
    location / { try_files \$uri \$uri.html \$uri/index.html /index.html; }
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
}
NGX

echo "== 3. App container"
if docker ps -a --format '{{.Names}}' | grep -qx aleeclub-app; then
  docker restart aleeclub-app >/dev/null
else
  docker run -d --name aleeclub-app --restart unless-stopped --network edge \
    -v "$DIR/html:/usr/share/nginx/html:ro" -v "$DIR/site.conf:/etc/nginx/conf.d/default.conf:ro" \
    nginx:alpine >/dev/null
fi
sleep 2
docker exec aleeclub-app nginx -t

echo "== 4. Edge Caddy"
if grep -q "$APP_DOMAIN" "$CADDYFILE"; then
  echo "  Caddyfile already has $APP_DOMAIN, not changed"
else
  cp "$CADDYFILE" "$CADDYFILE.bak-$(date +%Y%m%d-%H%M%S)"
  BAK=$(ls -t "$CADDYFILE".bak-* | head -1)
  printf '\n%s {\n\tencode gzip\n\treverse_proxy aleeclub-app:80\n}\n' "$APP_DOMAIN" >> "$CADDYFILE"
  if ! docker exec "$EDGE" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; then
    cat "$BAK" > "$CADDYFILE"
    echo "STOP: Caddy rejected the config. Caddyfile restored, nothing reloaded."; exit 1
  fi
fi
docker exec "$EDGE" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
echo "DONE: https://$APP_DOMAIN (API proxied to $API_UPSTREAM)"
