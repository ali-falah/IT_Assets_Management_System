# IT Asset Inventory Management System

A complete IT Asset Inventory Management System built with a NestJS backend and an Angular 21 frontend.

## 🚀 Technologies

### Backend
- **NestJS**: Scalable Node.js framework
- **TypeORM**: Modern ORM for TypeScript
- **PostgreSQL**: Relational database
- **Redis**: Caching and token blacklisting
- **MinIO**: S3-compatible object storage for asset images
- **Swagger**: API documentation (`/api/docs`)

### Frontend
- **Angular 21**: Standalone components, signals, robust routing
- **NgRx**: State management (Store, Effects)
- **TailwindCSS**: Utility-first CSS framework
- **AG Grid**: High-performance data grids
- **Chart.js**: Dynamic dashboard visualizations
- **ZXing**: QR/Barcode scanner integration
- **Lucide Icons**: Beautiful, consistent icon set

## 🌟 Key Features

- **Authentication & RBAC**: JWT login with `admin`, `technician`, `viewer`, and non-login `employee` roles.
- **Asset Management**: CRUD, lifecycle, assignments, and purchase data.
- **Master Data**: Manage Categories, Locations, Statuses, and Users.
- **Dynamic Dashboard**: KPIs and charts visualizing asset statuses and categories.
- **Barcode/QR Scanning**: Integrated webcam scanner for quick asset lookup and actions.
- **In-app Notifications**: Role-targeted inventory activity notifications.
- **Image Uploads**: Private MinIO/S3-compatible storage with authenticated downloads.
- **Delivery Documents**: Configurable PDF handover documents with logo, representative signature, preview, editable printed names, and versioned history.

---

## 🛠️ Local Setup Instructions

### Prerequisites
Make sure you have the following installed on your machine:
- Node.js 20.19+
- PostgreSQL
- Redis
- MinIO

### 1. Backend Setup

1. Navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in your local database, Redis, and MinIO credentials:
   ```bash
   cp ../.env.example .env
   ```
4. Run TypeORM migrations and seed the required roles/statuses:
   ```bash
   npm run migration:run
   ```
5. Create the initial administrator explicitly (set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` first):
   ```bash
   npm run seed
   ```
6. Start the backend server:
   ```bash
   npm run start:dev
   ```
   *API: `http://localhost:3000` — Swagger: `http://localhost:3000/api/docs` in development*

### 2. Frontend Setup

1. Navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install --legacy-peer-deps
   ```
   *(Note: `--legacy-peer-deps` may be required by the current Angular/AG Grid peer dependency combination.)*
3. Start the Angular development server:
   ```bash
   npm start
   ```
   *The web app will be available at `http://localhost:4200`*

### 3. Android Mobile App (Tauri 2)

To build and deploy the Android app (`.apk`) for debug testing or production release, see the complete step-by-step guide:
👉 **[Android Build & Deployment Guide](docs/ANDROID_DEPLOYMENT.md)**

---

## 📝 Design Decisions

- **Standalone Components**: The frontend exclusively uses Angular standalone components to reduce boilerplate and improve maintainability.
- **Token Blacklisting**: Redis is used to blacklist JWT tokens upon logout, ensuring absolute security for invalidated sessions.
- **Private Object Storage**: MinIO/S3-compatible storage is private; files are served through authenticated API endpoints.
- **Tailwind + Inter**: Chosen for building a modern, clean, and highly responsive UI without the bloat of traditional component libraries.

### 4. Docker (optional)

Set a strong `JWT_SECRET` in your shell or a local `.env` file, then build and start the stack:

```bash
docker compose up --build -d
docker compose run --rm backend npm run migration:run:prod
docker compose run --rm backend npm run seed:prod
```

The web app is served at `http://localhost:8080/it-asset/`; the API stays on the internal Compose network and is reached through the frontend proxy. The seed command requires `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the same environment file. The Compose setup is for local/test use; terminate TLS at a trusted reverse proxy before exposing it to users.

## ✅ Quality Checks

```bash
# Backend
cd backend
npx tsc -p tsconfig.json --noEmit
npm test -- --runInBand

# Frontend
cd ../frontend
npx tsc -p tsconfig.app.json --noEmit
npm test -- --watch=false --browsers=ChromeHeadless
```

CI runs these targeted checks on pushes and pull requests. Avoid full production builds for small changes unless a deployable artifact is required.

## 🧭 Environment Guides

- [Development environment](docs/DEVELOPMENT.md) — isolated `devDB`, backend on `3001`, frontend on `4200`.
- [Production environment](docs/PRODUCTION.md) — `it_assets`, PM2 backend, nginx frontend and HTTPS.

## 🔐 Operations & Security

- [Database backup and restore](docs/DATABASE_BACKUP_AND_RESTORE.md)
- [Security verification checklist](docs/SECURITY_VERIFICATION.md)
- [Dependency security notes](docs/DEPENDENCY_SECURITY.md)
- [Audit remediation summary](docs/REMEDIATION_SUMMARY.md)

## 🤝 Contribution

Contributions, issues, and feature requests are welcome. Feel free to check the issues page if you want to contribute.
