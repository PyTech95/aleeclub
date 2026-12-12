#!/usr/bin/env bash
# Deploys the Alee Club website on a VPS whose ports 80/443 belong to a shared
# "edge" Caddy container (docker network "edge"). Other sites are untouched:
#  - the site runs in its own nginx:alpine container "aleeclub-site"
#  - one block is APPENDED to the edge Caddyfile (backup kept); if Caddy rejects
#    the new config, the Caddyfile is restored and nothing is reloaded.
# Usage: bash deploy-caddy-edge.sh [branch]
set -euo pipefail
BRANCH=${1:-main}
DIR=/docker/aleeclub-site
CADDYFILE=${CADDYFILE:-/docker/farmerfoods/deploy/edge/Caddyfile}
EDGE=${EDGE:-edge-caddy-1}
DOMAINS="aleeclub.io, www.aleeclub.io"

echo "== 1. Download website ($BRANCH)"
mkdir -p "$DIR"; cd "$DIR"
rm -rf src && mkdir src
curl -fsSL "https://codeload.github.com/PyTech95/aleeclub/tar.gz/refs/heads/$BRANCH" | tar -xz -C src --strip-components=1
[ -f src/website/index.html ] || { echo "STOP: website not found on $BRANCH"; exit 1; }
rm -rf html.new && cp -r src/website html.new
# nginx config for inside the container (old .php redirects included)
sed -e 's/server_name .*/server_name _;/' -e 's#root .*#root /usr/share/nginx/html; absolute_redirect off;#' \
    -e '/listen \[::\]:80;/d' src/website/deploy/nginx-aleeclub-site.conf > site.conf
rm -rf html.new/deploy src
rm -rf html.old; [ -d html ] && mv html html.old; mv html.new html

echo "== 2. Site container"
if docker ps -a --format '{{.Names}}' | grep -qx aleeclub-site; then
  docker restart aleeclub-site >/dev/null
else
  docker run -d --name aleeclub-site --restart unless-stopped --network edge \
    -v "$DIR/html:/usr/share/nginx/html:ro" -v "$DIR/site.conf:/etc/nginx/conf.d/default.conf:ro" \
    nginx:alpine >/dev/null
fi
sleep 2
docker exec aleeclub-site nginx -t

echo "== 3. Edge Caddy"
if grep -q "aleeclub.io" "$CADDYFILE"; then
  echo "  Caddyfile already has aleeclub.io, not changed"
else
  cp "$CADDYFILE" "$CADDYFILE.bak-$(date +%Y%m%d-%H%M%S)"
  BAK=$(ls -t "$CADDYFILE".bak-* | head -1)
  # append (keeps the same file inode, so the container's bind mount sees it)
  printf '\n%s {\n\tencode gzip\n\treverse_proxy aleeclub-site:80\n}\n' "$DOMAINS" >> "$CADDYFILE"
  if ! docker exec "$EDGE" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; then
    cat "$BAK" > "$CADDYFILE"
    echo "STOP: Caddy rejected the config. Caddyfile restored, nothing reloaded."; exit 1
  fi
fi
docker exec "$EDGE" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
echo
echo "DONE. Caddy will fetch HTTPS certificates for $DOMAINS in a minute."
