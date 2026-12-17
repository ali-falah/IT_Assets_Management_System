#!/usr/bin/env bash
# Install/build and deploy the production environment:
#   - Backend dependencies, build, migrations, PM2 reload
#   - Frontend dependencies, production build, publish to nginx web root
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
WEB_ROOT="${WEB_ROOT:-/var/www/html/it-asset}"
NGINX_USER="${NGINX_USER:-nginx}"

if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  echo "Missing backend/.env. Copy ../.env.example to backend/.env and configure production values first." >&2
  exit 1
fi

echo "==> Installing backend dependencies and building"
(cd "$BACKEND_DIR" && npm ci && npm run build)

echo "==> Running production migrations against it_assets"
(cd "$BACKEND_DIR" && npm run migration:run:prod)

echo "==> Starting/reloading backend with PM2"
if pm2 describe it-assets-backend >/dev/null 2>&1; then
  (cd "$BACKEND_DIR" && pm2 reload it-assets-backend --update-env)
else
  (cd "$BACKEND_DIR" && pm2 start ecosystem.config.cjs)
  pm2 save
fi

echo "==> Installing frontend dependencies and building"
(cd "$FRONTEND_DIR" && npm ci --legacy-peer-deps && npx ng build --configuration production)

echo "==> Publishing frontend to $WEB_ROOT"
if [[ -d "$WEB_ROOT" ]]; then
  BACKUP="$WEB_ROOT.backup.$(date +%Y%m%d_%H%M%S)"
  sudo cp -a "$WEB_ROOT" "$BACKUP"
  echo "    Backup saved to $BACKUP"
fi
sudo mkdir -p "$WEB_ROOT"
sudo rsync -a --delete "$FRONTEND_DIR/dist/frontend/browser/" "$WEB_ROOT/"
sudo chown -R "$NGINX_USER:$NGINX_USER" "$WEB_ROOT"

echo "==> Reloading nginx"
sudo nginx -t
sudo systemctl reload nginx

echo "==> Production environment is ready"
