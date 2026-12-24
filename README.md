# ClaimVault

ClaimVault is a full-stack warranty and purchase tracker built for households in India. Users store purchase details and receipt photos, track standard and extended warranties, and receive 30-day and 7-day expiry reminders.

## Tech Stack

- **Frontend (`apps/web`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 *(TanStack Query, React Hook Form + Zod coming in Phase 2+)*
- **Backend (`apps/api`):** NestJS 12 (ESM + TypeScript), separate REST API
- **Database:** PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`)
- **Cache / Queue:** Redis 7 + `ioredis` *(BullMQ coming in later phases)*
- **Photo storage:** private AWS S3 bucket with presigned URLs
- **Local Infrastructure:** Docker Compose (PostgreSQL 16 + Redis 7)

## Repository Structure

```text
ClaimVault/
  apps/
    api/          # NestJS REST API (http://localhost:4000/api)
    web/          # Next.js UI-only frontend (http://localhost:3000)
  services/
    ocr/          # Python FastAPI + OpenCV + PaddleOCR (later phase)
  docker-compose.yml
  PROGRESS.md
```

Each app is independent with its own `package.json` (no monorepo tooling).

## Prerequisites

- Node.js 20+ LTS (tested on Node 24)
- Docker Desktop (WSL2 backend on Windows)
- Git

## Running Locally (Windows PowerShell)

### 1. Environment Files

Copy each `.env.example` template and fill in your local values:

```powershell
Copy-Item .env.example .env
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env.local
```

Make sure `POSTGRES_PASSWORD` in root `.env` matches the password inside `DATABASE_URL` in `apps/api/.env`.

Photos need an S3 bucket. Fill in the `S3_` values in `apps/api/.env`:

- **Bucket:** keep "Block all public access" on. Under Permissions, set this CORS rule:

  ```json
  [{ "AllowedOrigins": ["http://localhost:3000"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"] }]
  ```

- **IAM user:** allow only `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on `arn:aws:s3:::YOUR-BUCKET/items/*`, then create an access key.

### 2. Start PostgreSQL 16 & Redis 7

```powershell
docker compose up -d
docker ps
```

### 3. Run the Backend API (`apps/api`)

```powershell
cd apps/api
npm install
npx prisma migrate dev
npx prisma generate
npm run start:dev
```

API runs on **`http://localhost:4000/api`** (health check: `GET http://localhost:4000/api/health`).

### 4. Run the Frontend Web App (`apps/web`)

Open a second PowerShell terminal from the repo root:

```powershell
cd apps/web
npm install
npm run dev
```

Frontend runs on **`http://localhost:3000`** Live health status for the API, PostgreSQL and Redis is at `/status`.

### 5. Run the Tests

With Docker running, from `apps/api`:

```powershell
npm test
npm run test:e2e
```

The e2e tests create and use their own `claimvault_test` database and a fake S3.
