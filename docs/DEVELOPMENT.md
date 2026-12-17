# Development Environment Guide

This guide runs the full application locally with an isolated development database.

| Part | URL | Database |
|---|---|---|
| Frontend (Angular) | `http://localhost:4200` | — |
| Backend (NestJS) | `http://127.0.0.1:3001` | `devDB` |
| PostgreSQL | `127.0.0.1:5432` | — |
| Redis | `127.0.0.1:6379` | — |
| MinIO | `http://127.0.0.1:9000` | — |

Production runs on port `3000` with the `it_assets` database. Keep development on port `3001` and `devDB` so both can run on the same machine safely. See [PRODUCTION.md](PRODUCTION.md).

## 1. Prerequisites

- Node.js 20.19 or newer
- npm
- PostgreSQL
- Redis
- MinIO

Check the versions:

```bash
node -v
npm -v
psql --version
redis-cli ping        # expects PONG
```

## 2. Install dependencies

From the project root:

```bash
cd backend
npm install

cd ../frontend
npm install --legacy-peer-deps
```

The frontend uses `--legacy-peer-deps` because of the Angular/AG Grid peer combination.

## 3. Configure the backend

### 3.1 Base environment file

Create `backend/.env` from the example at the project root:

```bash
cd backend
cp ../.env.example .env
```

Edit `backend/.env` and set at least:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASS=your-postgres-password
DB_NAME=it_assets

JWT_SECRET=at-least-16-random-characters
JWT_EXPIRES_IN=1h

REDIS_HOST=127.0.0.1
REDIS_PORT=6379

MINIO_ENDPOINT=127.0.0.1
MINIO_PORT=9000
MINIO_USE_SSL=false
MINIO_ACCESS_KEY=your-minio-access-key
MINIO_SECRET_KEY=your-minio-secret-key
MINIO_BUCKET=it-assets

PORT=3001
```

`backend/.env` is gitignored. Never commit it.

### 3.2 Create an isolated development database

Do not develop against `it_assets`; that is the production database.

Create `devDB`:

```bash
createdb -h 127.0.0.1 -U postgres devDB
```

Option A — start with an empty database (recommended for a fresh checkout):

```bash
cd backend
npm run migration:run
```

Option B — copy the current production/primary database:

```bash
pg_dump -h 127.0.0.1 -U postgres -Fc it_assets > /tmp/it_assets.dump
pg_restore -h 127.0.0.1 -U postgres -d devDB --no-owner --no-privileges /tmp/it_assets.dump
```

If nothing is connected to `it_assets`, `createdb -T it_assets devDB` also works.

### 3.3 Point development at `devDB`

Create `backend/.env.development.local` (gitignored by `.env.*.local`):

```dotenv
DB_NAME=devDB
```

How environment files are loaded:

| Priority | File |
|---|---|
| 1 (highest) | `.env.<NODE_ENV>.local` |
| 2 | `.env.local` |
| 3 | `.env.<NODE_ENV>` |
| 4 (lowest) | `.env` |

`NODE_ENV` defaults to `development` when unset. Shell/process environment variables override every file.

This means:

- Development (`NODE_ENV` unset) loads `.env.development.local`, then `.env` → `devDB`.
- Production (`NODE_ENV=production`) skips `.env.development.local` and uses `.env` → `it_assets`.

## 4. Migrations and initial data

The migration and seed commands use the same environment-file loader as the app.

```bash
cd backend

# Applies pending migrations to devDB
npm run migration:run

# Creates the initial administrator (shell values override the .env file)
ADMIN_EMAIL=admin@example.com \
ADMIN_PASSWORD='a-strong-password' \
ADMIN_NAME='Administrator' \
npm run seed:admin
```

`npm run migration:run` uses `src/data-source.ts`. Because development loads `.env.development.local`, it targets `devDB`.

Do not run `npm run migration:run:prod` on a development database. That command forces `NODE_ENV=production` and targets `it_assets`.

Other useful commands:

```bash
npm run migration:generate -- src/migrations/AddSomething
npm run migration:revert
```

## 5. Start the backend

Run the backend on port `3001`:

```bash
cd backend
PORT=3001 npm run start:dev
```

Verify:

```bash
curl http://127.0.0.1:3001/health
```

Swagger is available in development at:

```text
http://127.0.0.1:3001/api/docs
```

If port `3000` is free and you are **not** running the production backend locally, you can omit `PORT=3001` and use the default `3000`. In that case start the frontend with `npm start` instead of `npm run start:dev` (see below).

## 6. Start the frontend

The frontend sends `/api/*` requests to the backend through a development proxy.

If the backend is on `3001`:

```bash
cd frontend
npm run start:dev
```

This uses `frontend/proxy.dev.conf.json` and forwards `/api` to `http://127.0.0.1:3001`.

If the backend is on `3000`:

```bash
cd frontend
npm start
```

This uses `frontend/proxy.conf.json` and forwards `/api` to `http://127.0.0.1:3000`.

Open:

```text
http://localhost:4200
```

## 7. Local services

### PostgreSQL

```bash
pg_isready -h 127.0.0.1 -p 5432
```

### Redis

```bash
redis-server
redis-cli ping
```

### MinIO

```bash
minio server ~/minio-data --console-address ":9001"
```

Log in to the console at `http://127.0.0.1:9001`, or create the bucket with the MinIO client:

```bash
mc alias set local http://127.0.0.1:9000 <MINIO_ACCESS_KEY> <MINIO_SECRET_KEY>
mc mb local/it-assets
```

The backend checks and creates the bucket on startup if the credentials allow it.

## 8. Tests and quality checks

Backend:

```bash
cd backend
npx tsc -p tsconfig.json --noEmit
npm test -- --runInBand
```

Frontend:

```bash
cd frontend
npx tsc -p tsconfig.app.json --noEmit
CHROME_BIN=/usr/bin/brave-browser bash scripts/test-ci.sh
```

Change `CHROME_BIN` if your browser is installed elsewhere.

Production build checks:

```bash
cd backend && npm run build
cd ../frontend && npx ng build --configuration production
```

## 9. Troubleshooting

### Backend starts on the wrong database

Check the active connections:

```sql
SELECT datname, usename, count(*)
FROM pg_stat_activity
WHERE datname IN ('it_assets', 'devDB')
GROUP BY datname, usename;
```

- Development should show `devDB`.
- Production should show `it_assets`.

If development shows `it_assets`, check:

1. `backend/.env.development.local` contains `DB_NAME=devDB`.
2. `NODE_ENV` is not set to `production` in your shell.
3. `DB_NAME` is not exported in the shell, which would override the file.
4. You restarted the backend after changing the file.

### Port already in use

```bash
ss -ltnp | grep -E ':3000|:3001|:4200'
```

If `3000` is used by the production PM2 process, use `3001` for development.

### API requests return 404 or connection refused

- Backend on `3001` → use `npm run start:dev` in the frontend.
- Backend on `3000` → use `npm start` in the frontend.
- Confirm the proxy target in `frontend/proxy.dev.conf.json` or `frontend/proxy.conf.json`.

### Stale frontend build

```bash
cd frontend
rm -rf .angular/cache
npm run start:dev
```

### Redis or MinIO connection errors

Verify `REDIS_HOST`/`REDIS_PORT` and the MinIO endpoint/credentials in `backend/.env`, then restart the backend.

## 10. Do not commit

These are local-only and already ignored:

- `backend/.env`
- `backend/.env.development.local`
- `backend/secrets/`
- `dist/`
- `.angular/`
- `backups/`
