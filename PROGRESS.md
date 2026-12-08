# ClaimVault — Engineering Progress Log

A running log of what I built, learned, debugged, and decided in each phase (used for my README and interview prep).

---
## 12/7/2026
## Phase 0: Environment Setup

### What I Built
- Installed and verified the local full-stack Windows dev toolchain: Node.js 24 LTS, npm 11, Git 2.55, WSL2, Docker Desktop + Compose v5, DBeaver, and Bruno.
- Created the project folder structure (`apps/`, `services/`) with an independent-app layout (no monorepo tooling).
- Initialized Git on branch `main`, connected to GitHub (`origin`), and configured `.gitignore` (blocking `node_modules/`, `.env`, `.env.*`, `dist/`, `.next/`, logs, and OS files while allowing `.env.example` via negation).
- Created `docker-compose.yml` running pinned `postgres:16` (port `5432`, named volume `postgres_data`, `.env` interpolation) and `redis:7` (port `6379`).
- Verified connectivity to both PostgreSQL (via DBeaver) and Redis (via `docker exec -it claimvault-redis redis-cli PING`).
- Verified Postgres data persistence across a full container destroy & recreate (`docker compose down` -> `docker compose up -d`).
- Made a clean Conventional Commit (`chore: setup docker compose for postgres and redis`) and pushed to `main` with `.env` safely excluded.

### What I Learned
- **Docker primitives:** Image (read-only pre-built blueprint) vs. Container (disposable running instance) vs. Volume (persistent storage living outside the container lifecycle).


- **Linux containers on Windows:** When running Linux containers on a Windows machine, we need a Linux environment because Windows uses a different kernel (Windows NT kernel), which cannot directly run Linux containers. This Linux environment is provided by **WSL2 (Windows Subsystem for Linux 2)**, which runs a lightweight virtual machine containing a real Linux kernel. Docker Desktop uses this Linux kernel to create and manage multiple Linux containers. These containers share the same Linux kernel rather than running separate operating system kernels. Although they share the kernel, they remain isolated from one another using **Linux namespaces**, which isolate processes, networks, filesystems, and other resources, and **cgroups (Control Groups)**, which control resource consumption such as CPU and RAM. For example, we can run separate containers for a Node.js backend, PostgreSQL database, and Redis, all sharing the same Linux kernel. Finally, Docker Desktop provides port forwarding, allowing applications running inside Linux containers to be accessed from Windows through `localhost` (for example, `localhost:3000`). This makes it possible to develop and run Linux-based applications on Windows without installing a separate Linux operating system.

- **Local dev vs. production:** Local Docker containers are only a safe sandbox on my laptop; production runs 24/7 on cloud servers (Vercel, Render/Railway, Neon, managed Redis, S3) using the exact same code with different `.env` values.

- **DB viewers vs. databases:** Tools like DBeaver are purely clients/viewers — actual table data lives in the Docker named volume (`claimvault_postgres_data`).

- **Docker Compose lifecycle:** `docker compose down` removes containers and networks while preserving volumes; `docker compose down -v` also deletes volumes.

- **Secrets hygiene & Git:** `.env` never goes into Git; `.env.example` documents required keys with dummy placeholders; Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`) keep history readable.

### Mistakes & Real Bugs Debugged
- **DBeaver `FATAL: invalid value for parameter "TimeZone": "Asia/Calcutta"`:** Java/DBeaver sent the legacy IST timezone ID `Asia/Calcutta`, which modern Debian 13 inside `postgres:16` rejects in favor of `Asia/Kolkata`. Fixed by setting DBeaver's client timezone preference to `Asia/Kolkata`.

### Key Decisions & Why
- **Dockerized Postgres 16 & Redis 7 instead of native Windows installs:** Matches Linux production, avoids background service bloat, supports Redis cleanly (no official native Windows Redis), and pins major versions instead of `:latest`.
- **Named volume (`postgres_data`) instead of a Windows bind mount:** Keeps Postgres data on WSL2's fast native Linux filesystem and avoids Windows/Linux file-permission issues.
- **`.env` interpolation (`${POSTGRES_PASSWORD}`) in `docker-compose.yml` + `.env.example`:** Avoids hardcoding even local credentials in Git-tracked files and validates `.gitignore` early.
- **Omitted deprecated `version:` key in `docker-compose.yml`:** Follows modern Docker Compose v2+/v5 specification.









---
# 8/12/2026
## Phase 1: Full-Stack Skeleton (NestJS + Prisma + Redis + Next.js)

### What I Built
- **NestJS 12 API (`apps/api`, ESM + TypeScript + Vitest):**
  - Configured port `4000`, global `/api` prefix, structured `Logger`, and strict CORS allowing only `http://localhost:3000` with `credentials: true`.
  - Added `@nestjs/config` with Zod v4 startup validation (`PORT`, `DATABASE_URL`, `REDIS_URL`) using NestJS 12's native Standard Schema support so missing/invalid env vars fail fast on boot.
  - Set up **Prisma 7** (`prisma@7.10.1`, `prisma7.config.ts`, `@prisma/adapter-pg`, `pg`), authored the first `User` model (`id` UUID, unique `email`, `passwordHash`, `name`, `createdAt`, `updatedAt`, mapped to snake_case `users` table), ran the initial migration (`init_user`), generated the Prisma Client into `src/generated/prisma`, and inspected both the generated SQL and DBeaver tables (`users` + `_prisma_migrations`).
  - Built `@Global()` `PrismaModule`/`PrismaService` (with `OnModuleInit` / `OnModuleDestroy` hooks) and `RedisModule`/`RedisService` (wrapping `ioredis` with fail-fast options and `'error'` listener).
  - Built `HealthModule` (`GET /api/health`) checking Postgres (`SELECT 1`) and Redis (`PING`) in parallel via `Promise.all`, returning `200 OK` when healthy and `503 Service Unavailable` with `{ status, db, redis }` when either dependency is down.
- **Next.js 16 Frontend (`apps/web`, App Router + React 19 + Tailwind CSS 4):**
  - Configured `NEXT_PUBLIC_API_URL` in `.env.local` (gitignored) and `.env.example`.
  - Built the status dashboard **twice** — first as a Server Component (with Next.js 16 `<Suspense>` + `cache: 'no-store'`) and then as a Client Component (`HealthDashboard.tsx` using `useState` + `useEffect` + `fetch`), observing the real differences in Chrome's Network tab and View Page Source.
  - Styled the dashboard with Tailwind CSS (green `ok` / red `error` / amber `unknown` indicators, skeleton loading state, Refresh button, and distinct error banners) and verified all 3 failure modes (stopping Postgres, Redis, and NestJS).
- Added root `README.md` with setup & run instructions.

### What I Learned
- **NestJS vs. Next.js:** NestJS (`apps/api`, port `4000`) is pure JSON backend; Next.js (`apps/web`, port `3000`) is UI-only and never touches Postgres/Redis directly.
- **NestJS architecture & DI:** Modules bundle features, Controllers handle HTTP routing, Services hold logic, `@Global()` + `exports` share providers across modules, and decorators attach runtime metadata (`experimentalDecorators` + `emitDecoratorMetadata`).
- **ESM + `nodenext`:** Relative TypeScript imports in NestJS 12 ESM end in `.js` (e.g., `./health.service.js`), and type-only imports use `type` (`isolatedModules`).
- **Prisma 7 internals:** `schema -> migration -> client`, how `@map`/`@@map` produce clean snake_case Postgres tables, why `id` (UUID) and `updated_at` are generated by Prisma Client in JS while `DEFAULT CURRENT_TIMESTAMP` runs in Postgres, and how `_prisma_migrations` tracks applied SQL checksums.
- **CORS & Security:** Same-Origin Policy is enforced by browsers (not Bruno or Server Components); never combine `origin: '*'` with `credentials: true` (required for `httpOnly` auth cookies); never expose secrets with `NEXT_PUBLIC_`.
- **Next.js Server vs. Client Components:** Server Components fetch on the Node server (zero browser Network call, zero CORS, HTML present in View Page Source); Client Components (`'use client'`) run in Chrome for interactive state (`useState`, `useEffect`, click handlers).

### Mistakes & Real Bugs Debugged
- **Prisma 8 RC CLI mismatch:** `npm install -D prisma` initially pulled `8.0.0-rc.40` (a pre-release candidate!) while `@prisma/client` was stable `7.10.1`, causing `--datasource-provider` to fail. Fixed by pinning `prisma@7` (`7.10.1`) so CLI and client versions match.
- **Prisma 7 output vs. NestJS `tsconfig.build.json`:** Default `output = "../generated/prisma"` sat outside `rootDir: "./src"`, which would break `nest build`. Moved output to `"../src/generated/prisma"` and gitignored `/src/generated/prisma`.
- **Hand-writing NestJS files:** Practiced writing `HealthService`, `HealthController`, `HealthModule`, and `updatedAt` in `schema.prisma`, catching and fixing missing `{`, missing `@Controller` class wrapper + DI constructor, wrong `: string` return type, and small typos (`heathService`, `updateAt`).
- **`apps/web/.gitignore` overriding `!.env.example`:** Default `create-next-app` `.gitignore` had `.env*` without `!.env.example`; added `!.env.example` so the template commits cleanly.

### Key Decisions & Why
- **NestJS 12 ESM + Vitest:** Aligns cleanly with Node 24, ESM-first Prisma 7, and fast Vitest testing.
- **Zod v4 for env validation via NestJS 12 Standard Schema:** Reuses the same validation library as the frontend and fails fast on startup if `.env` is misconfigured.
- **UUID primary keys + snake_case SQL mapping (`@map`/`@@map`):** Prevents sequential ID enumeration attacks and keeps Postgres SQL clean without quoted identifiers.
- **Parallel health checks (`Promise.all`) + HTTP `503` on failure + fail-fast `ioredis` (`enableOfflineQueue: false`):** Prevents `/api/health` from hanging when Redis is down and gives cloud load balancers accurate HTTP status codes.

