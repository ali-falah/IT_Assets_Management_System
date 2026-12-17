# Production Environment Guide

This guide deploys the application with:

- **nginx** serving the Angular build and proxying `/api/`
- **PM2** running the NestJS backend on port `3000`
- **PostgreSQL** database `it_assets`
- **Redis** and **MinIO** as private services

```text
Browser
  │
  ├── https://<SERVER>/it-asset/  ──► nginx ──► /var/www/html/it-asset
  │
  └── https://<SERVER>/api/       ──► nginx ──► https://127.0.0.1:3000
                                                   │
                                                   ├── PostgreSQL: it_assets
                                                   ├── Redis
                                                   └── MinIO
```

For local development, use `devDB` on port `3001`. See [DEVELOPMENT.md](DEVELOPMENT.md).

## 1. Host assumptions

Adjust these values to your server:

| Item | Example |
|---|---|
| Application directory | `/home/ali/Projects/IT Assets Inventory` |
| Backend directory | `.../backend` |
| Frontend build | `.../frontend/dist/frontend/browser` |
| Web root | `/var/www/html/it-asset` |
| nginx config | `/etc/nginx/conf.d/sites.conf` |
| nginx TLS certificate | `/etc/nginx/ssl/it-assets.crt` |
| nginx TLS key | `/etc/nginx/ssl/it-assets.key` |
| Public URL | `https://192.168.0.102/it-asset/` |
| Backend port | `3000` |
| PM2 app name | `it-assets-backend` |
| Database | `it_assets` |

Install Node.js 20.19+, PostgreSQL, Redis, MinIO, nginx, and PM2.

```bash
npm install -g pm2
```

## 2. Production environment file

Create `backend/.env` from the example:

```bash
cd backend
cp ../.env.example .env
chmod 600 .env
```

Minimum production values:

```dotenv
NODE_ENV=production

DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASS=<strong-database-password>
DB_NAME=it_assets

JWT_SECRET=<long-random-secret>
JWT_EXPIRES_IN=1h

REDIS_HOST=127.0.0.1
REDIS_PORT=6379

MINIO_ENDPOINT=127.0.0.1
MINIO_PORT=9000
MINIO_USE_SSL=false
MINIO_ACCESS_KEY=<strong-access-key>
MINIO_SECRET_KEY=<strong-secret-key>
MINIO_BUCKET=it-assets

CORS_ORIGINS=https://<SERVER>
TRUST_PROXY=1
```

`backend/.env` is gitignored. Never commit it.

### Environment file priority

| Priority | File |
|---|---|
| 1 (highest) | `.env.production.local` |
| 2 | `.env.local` |
| 3 | `.env.production` |
| 4 (lowest) | `.env` |

The PM2 process also sets `NODE_ENV=production`, `PORT=3000`, HTTPS, and `CORS_ORIGINS` in `backend/ecosystem.config.cjs`. Shell/process values override file values, so update the ecosystem file when the public origin, port, or certificate paths change.

Because production sets `NODE_ENV=production`, `backend/.env.development.local` is **not** loaded. Production therefore uses `it_assets`, while development uses `devDB`.

## 3. Build and migrate the backend

```bash
cd backend

npm ci
npm run build
npm run migration:run:prod
```

`migration:run:prod` forces `NODE_ENV=production` and reads `dist/data-source.js`, so always build first.

On a **first install only**, create the initial administrator:

```bash
ADMIN_EMAIL=admin@example.com \
ADMIN_PASSWORD='a-strong-password' \
ADMIN_NAME='Administrator' \
npm run seed:prod
```

The seed requires `ADMIN_EMAIL` and `ADMIN_PASSWORD`; `ADMIN_NAME` is optional.

## 4. HTTPS certificates for the backend

`backend/ecosystem.config.cjs` expects:

```text
backend/secrets/dev.key
backend/secrets/dev.crt
```

Replace them with your real certificate and key, or update these variables in `ecosystem.config.cjs`:

```dotenv
HTTPS_ENABLED=true
HTTPS_KEY_PATH=secrets/dev.key
HTTPS_CERT_PATH=secrets/dev.crt
```

If HTTPS is disabled, change the nginx proxy target from `https://127.0.0.1:3000/` to `http://127.0.0.1:3000/`.

Keep `backend/secrets/` private. It is gitignored.

The nginx certificate is separate:

```text
/etc/nginx/ssl/it-assets.crt
/etc/nginx/ssl/it-assets.key
```

Replace the self-signed certificate before exposing the app to real users.

## 5. Start the backend with PM2

From the backend directory:

```bash
cd backend
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

`pm2 startup` prints a command; run it once with `sudo` so PM2 restarts on boot.

Check status and logs:

```bash
pm2 status
pm2 logs it-assets-backend --lines 100
pm2 env <id> | grep -E 'NODE_ENV|DB_NAME|PORT'   # id from pm2 status
```

Expected:

```text
NODE_ENV=production
DB_NAME=it_assets
PORT=3000
```

After changing `ecosystem.config.cjs` or environment values:

```bash
pm2 reload it-assets-backend --update-env
```

Verify the backend directly:

```bash
curl -k https://127.0.0.1:3000/health
```

## 6. Build and deploy the frontend

```bash
cd frontend

npm ci --legacy-peer-deps
npx ng build --configuration production
```

Back up the current web root, then publish the new build:

```bash
sudo cp -a /var/www/html/it-asset \
  "/var/www/html/it-asset.backup.$(date +%Y%m%d_%H%M%S)"

sudo rsync -a --delete dist/frontend/browser/ /var/www/html/it-asset/
sudo chown -R nginx:nginx /var/www/html/it-asset

sudo nginx -t
sudo systemctl reload nginx
```

On Debian/Ubuntu the nginx user is usually `www-data` instead of `nginx`; use the user that owns your nginx web root.

The deployment replaces hashed JS/CSS files. `index.html` is served with `no-cache`, so a normal refresh picks up the new bundle. If a browser still has an old chunk, hard-refresh once.

## 7. nginx configuration

The repository includes the site configuration at [nginx-sites.conf](nginx-sites.conf). On this host the active file is `/etc/nginx/conf.d/sites.conf`.

Review the file and **merge** the `/it-asset/` and `/api/` locations into your existing server block. Do not overwrite other sites that share the same nginx instance. Then validate and reload:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Key behavior:

- `/it-asset/` serves the Angular app from `/var/www/html/it-asset`.
- `try_files` falls back to `/it-asset/index.html` for SPA routes.
- `/api/` proxies to `https://127.0.0.1:3000/` and removes the `/api` prefix.
- `index.html` is never cached; hashed assets are cached for one year.

If your server name, certificate paths, or backend port differ, update the config before reloading nginx.

## 8. Verify the deployment

### Health checks

```bash
# Backend directly
curl -k https://127.0.0.1:3000/health

# Through nginx
curl -k https://<SERVER>/api/health

# Frontend
curl -k -I https://<SERVER>/it-asset/
```

### Database binding

Production must be on `it_assets`:

```bash
sudo -u postgres psql -d postgres -c \
  "SELECT datname, usename, count(*)
   FROM pg_stat_activity
   WHERE datname IN ('it_assets', 'devDB')
   GROUP BY datname, usename;"
```

Expected:

- Production connections → `it_assets`
- No production connection → `devDB`

A development backend may also be running on this host; in that case it should appear on `devDB`.

### PM2

```bash
pm2 status
pm2 logs it-assets-backend --lines 50
```

## 9. Update procedure

Run from the project root:

```bash
git pull

# Backend
cd backend
npm ci
npm run build
npm run migration:run:prod
pm2 reload it-assets-backend --update-env

# Frontend
cd ../frontend
npm ci --legacy-peer-deps
npx ng build --configuration production

sudo cp -a /var/www/html/it-asset \
  "/var/www/html/it-asset.backup.$(date +%Y%m%d_%H%M%S)"
sudo rsync -a --delete dist/frontend/browser/ /var/www/html/it-asset/
sudo chown -R nginx:nginx /var/www/html/it-asset
sudo nginx -t
sudo systemctl reload nginx
```

Take a database backup before running migrations. See [DATABASE_BACKUP_AND_RESTORE.md](DATABASE_BACKUP_AND_RESTORE.md).

## 10. Rollback

### Frontend

Restore the previous web-root backup:

```bash
sudo rsync -a --delete /var/www/html/it-asset.backup.<timestamp>/ /var/www/html/it-asset/
sudo chown -R nginx:nginx /var/www/html/it-asset
sudo systemctl reload nginx
```

### Backend

```bash
cd backend
git checkout <previous-working-commit>
npm ci
npm run build
pm2 reload it-assets-backend --update-env
```

Revert a database migration only when you are sure it is safe and have a backup:

```bash
npm run migration:revert:prod
```

### Database

Follow [DATABASE_BACKUP_AND_RESTORE.md](DATABASE_BACKUP_AND_RESTORE.md).

## 11. Security and operations checklist

- [ ] `NODE_ENV=production` is set by PM2.
- [ ] Production database is `it_assets`, not `devDB`.
- [ ] `JWT_SECRET` is long, random, and not the example value.
- [ ] Database, MinIO, and Redis credentials are strong and not defaults.
- [ ] `backend/.env` and `backend/secrets/` are not committed.
- [ ] `CORS_ORIGINS` lists only the real public origin(s).
- [ ] `TRUST_PROXY=1` (or the correct hop count) behind nginx.
- [ ] HTTPS is enabled for both nginx and the backend, with trusted certificates.
- [ ] PostgreSQL, Redis, and MinIO are not exposed to the public network.
- [ ] Swagger is unavailable in production (`NODE_ENV=production` disables it).
- [ ] `pm2 save` has been run and PM2 startup is configured.
- [ ] Database backups run on a schedule and restore has been tested.
- [ ] `pm2 logs` and nginx logs are monitored.

## 12. Optional Docker deployment

The repository also includes `docker-compose.yml` for a self-contained local/test stack. It is **not** the PM2 + nginx production setup described above.

```bash
docker compose up --build -d
docker compose run --rm backend npm run migration:run:prod
docker compose run --rm backend npm run seed:prod
```

The Compose frontend is served at `http://localhost:8080/it-asset/`. For real production, terminate TLS at a trusted reverse proxy and set strong secrets before starting it.
