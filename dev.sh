#!/usr/bin/env bash
# Start the local development environment:
#   - Backend (NestJS) on http://127.0.0.1:3001 using devDB
#   - Frontend (Angular) on http://localhost:4200 proxying /api to port 3001
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  echo "Missing backend/.env. Copy ../.env.example to backend/.env and configure it first." >&2
  exit 1
fi

if [[ ! -d "$BACKEND_DIR/node_modules" ]]; then
  echo "==> Installing backend dependencies"
  (cd "$BACKEND_DIR" && npm install)
fi

if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "==> Installing frontend dependencies"
  (cd "$FRONTEND_DIR" && npm install --legacy-peer-deps)
fi

echo "==> Running backend migrations against devDB"
(cd "$BACKEND_DIR" && npm run migration:run)

BACKEND_PID=""
FRONTEND_PID=""
cleanup() {
  echo
  echo "==> Stopping development servers"
  [[ -n "$FRONTEND_PID" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
  [[ -n "$BACKEND_PID" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> Starting backend on http://127.0.0.1:3001"
(cd "$BACKEND_DIR" && PORT=3001 npm run start:dev) &
BACKEND_PID=$!

echo "==> Starting frontend on http://localhost:4200"
(cd "$FRONTEND_DIR" && npm run start:dev) &
FRONTEND_PID=$!

wait -n "$BACKEND_PID" "$FRONTEND_PID"
