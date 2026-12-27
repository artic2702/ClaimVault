# ClaimVault

ClaimVault is a full-stack warranty and purchase tracker built for households in India. Users store purchase details and receipt photos, track standard and extended warranties, and get reminders by email 30, 7 and 1 day before one ends.

## Tech Stack

- **Frontend (`apps/web`):** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4 *(TanStack Query, React Hook Form + Zod coming in Phase 2+)*
- **Backend (`apps/api`):** NestJS 12 (ESM + TypeScript), separate REST API
- **Database:** PostgreSQL 16 + Prisma 7 (`@prisma/adapter-pg`)
- **Queue:** BullMQ on Redis 7, for the daily reminder scan and its emails
- **Email:** Resend
- **Photo storage:** private AWS S3 bucket with presigned URLs
- **Receipt reading (`services/ocr`):** Python 3.12, FastAPI, OpenCV and PaddleOCR
- **Local Infrastructure:** Docker Compose (PostgreSQL 16, Redis 7 and the OCR service)

## Repository Structure

```text
ClaimVault/
  apps/
    api/          # NestJS REST API (http://localhost:4000/api)
    web/          # Next.js UI-only frontend (http://localhost:3000)
  services/
    ocr/          # Reads bills: Python FastAPI + OpenCV + PaddleOCR (http://localhost:8000)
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

Emails are optional. Without a key, reminders only show on the Alerts page, and addresses can't be confirmed or passwords reset. To send them, create a [Resend](https://resend.com) API key with sending access and set `RESEND_API_KEY` in `apps/api/.env`. Until you verify your own domain and set `EMAIL_FROM`, Resend only delivers to the address you signed up with.

Phone notifications are optional too. Run `npx web-push generate-vapid-keys` once in `apps/api`, and put the pair in `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Without it, the switch isn't shown. Offline reading works only in the production build (`npm run build`, then `npm start`).

### 2. Start PostgreSQL, Redis and the OCR service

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

The e2e tests create and use their own `claimvault_test` database, with a fake S3, fake email and push services, and a stand-in for the OCR service.

The OCR service has its own tests. They need Python 3.12, and the first run downloads the models. From `services/ocr`:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest
```

## Hosting

**Live:** https://claim-vault-iota.vercel.app (the first visit after a quiet time can take about a minute)

Made to run on free plans: Vercel (web app), Render (API and Redis), Neon (PostgreSQL) and S3 (photos).

1. **Neon:** create a project in Singapore and copy the connection string without pooling.
2. **Render:** New, then Blueprint, and choose this repository. `render.yaml` creates the API and Redis, and Render asks for the missing values.
3. **Vercel:** import this repository with the root directory `apps/web`. Set `API_URL` to the Render address (without `/api`) and `PROXY_SECRET` to the value Render made.
4. On Render, set `WEB_URL` and `VAPID_SUBJECT` to the Vercel address, and add that address to the bucket's CORS rules.
