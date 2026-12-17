# IT Assets Inventory — Backend

NestJS 11 API for the IT Assets Inventory application.

## Requirements

- Node.js 20+
- PostgreSQL 14+
- Redis 6+
- MinIO or an S3-compatible service

## Setup

```bash
cd backend
npm install
cp .env.example .env
```

Configure the database, Redis, MinIO, JWT secret, CORS origins, port, and optional TLS settings in `backend/.env`.

For a local development database, apply the schema and seed the required roles/statuses:

```bash
npm run migration:run
npm run seed
```

The admin seed command requires `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the environment. Do not commit real credentials.

## Run

```bash
npm run start:dev
```

- API: `http://localhost:3000/api` when HTTP is enabled
- Swagger: `/api/docs`

If `TLS_KEY_PATH` and `TLS_CERT_PATH` are configured, the API starts with HTTPS; otherwise it starts with HTTP. In production, HTTPS should normally be terminated by a trusted reverse proxy.

## Quality checks

```bash
npx tsc -p tsconfig.json --noEmit
npm test -- --runInBand
npm run test:e2e
```

Do not run `npm run build` after every small change; use the targeted checks above unless a production artifact is explicitly required.

## Database operations

See [`docs/DATABASE_BACKUP_AND_RESTORE.md`](../docs/DATABASE_BACKUP_AND_RESTORE.md) for backup and restore commands.

For a compiled production deployment, use the production scripts:

```bash
npm run migration:run:prod
npm run seed:prod
```

## Main API areas

- `POST /auth/login`, `POST /auth/logout`, `GET /auth/profile`, `POST /auth/change-password`
- `GET /health` (public)
- `/users` and `/users/me` (admin-only mutations)
- `/assets`, `/assets/serial/:serialNumber`, `/assets/sync/delta`
- `/assignments`, `/dashboard/stats`
- `/notifications`
- `/assets/:assetId/attachments` and authenticated file downloads

All responses except streamed downloads use `{ success, data, timestamp }`. Validation rejects unknown fields. Login and user creation are rate-limited, and POST requests may use an `Idempotency-Key` header for safe offline replay.
