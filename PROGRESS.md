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


---
# 9/12/2026
## Phase 2: Authentication Backend (NestJS + Prisma + JWT + Cookies)

### End-to-End Workflows Built

#### 1. Register & Login Flow
```text
[ Client / Bruno ]  POST /api/auth/register  (or POST /api/auth/login)
     │
     ▼
1. ThrottlerGuard (@Throttle: max 5 req / 60s)
   • Blocks brute-force / bcrypt CPU DoS with 429 Too Many Requests.
     │
     ▼
2. Global ValidationPipe (whitelist + forbidNonWhitelisted + transform) + DTOs
   • RegisterDto: name (1–100), email (@IsEmail), password (8–72 chars).
   • LoginDto: email (@IsEmail), password (@IsNotEmpty).
   • Rejects bad input or sneaky extra fields (e.g. isAdmin) with 400 Bad Request.
     │
     ▼
3. AuthController ──► AuthService
   • Register: checks duplicate email (409), hashes password with bcrypt (cost 12),
               saves via UsersService, returns safe PublicUser (never passwordHash).
   • Login:    verifies password via bcrypt.compare(), returns same generic 401
               ("Invalid email or password") for wrong email OR wrong password.
               Signs 15m Access JWT (JWT_ACCESS_SECRET) + 7d Refresh JWT
               (JWT_REFRESH_SECRET + unique jti UUID).
               Stores SHA-256(refreshToken) in Postgres `refresh_tokens`.
     │
     ▼
4. setAuthCookies() via @Res({ passthrough: true })
   • Sets `access_token`  (httpOnly, sameSite: lax, path: /api,      maxAge: 15m)
   • Sets `refresh_token` (httpOnly, sameSite: lax, path: /api/auth, maxAge: 7d)
   • Returns JSON `{ user }` only — raw tokens never touch frontend JS.
```

#### 2. Protected Route (`GET /api/auth/me`) & Refresh Rotation Flow
```text
[ Client / Bruno ]  GET /api/auth/me  (Cookie: access_token=... attached automatically)
     │
     ▼
1. cookieParser() ──► parses Cookie header into req.cookies
     │
     ▼
2. @UseGuards(JwtAuthGuard)
   • Extracts access_token cookie (or Authorization: Bearer header)
   • Verifies signature & expiry with JWT_ACCESS_SECRET (401 if missing/tampered/expired)
   • Attaches req.user = { id: payload.sub, email: payload.email }
     │
     ▼
3. @CurrentUser() decorator ──► AuthController.me(user) ──► AuthService.getMe(user.id)
   • Fetches fresh user from Postgres and returns PublicUser (200 OK).

---

[ Client / Bruno ]  POST /api/auth/refresh  (Cookie: refresh_token=...)
     │
     ▼
1. Verify refresh JWT signature & expiry (JWT_REFRESH_SECRET)
2. Lookup SHA-256(refreshToken) in Postgres `refresh_tokens`
   • Already revoked (revoked_at != NULL)?
     ──► REUSE DETECTED! Revoke ALL active tokens for that userId + clear cookies + 401!
   • Active?
     ──► Atomically revoke old row (`updateMany` where revokedAt: null),
         issue fresh Access + Refresh pair, set new httpOnly cookies, return 200 `{ user }`.
```

### What I Built
- **Database Schema (`apps/api/prisma/schema.prisma`):** Added `RefreshToken` model (`id` UUID, `userId` FK with `onDelete: Cascade`, unique `tokenHash`, `expiresAt`, optional `revokedAt`, `createdAt`, optional `userAgent`, `@@index([userId])`, mapped to `refresh_tokens`) + `refreshTokens` back-relation on `User`. Applied `add_refresh_tokens` migration and inspected generated SQL + DBeaver.
- **Users & Auth Modules:** Built `UsersModule`/`UsersService` (case-insensitive email normalization) and `AuthModule`/`AuthController`/`AuthService`.
- **DTO Validation:** Installed `class-validator` & `class-transformer`, created `RegisterDto` and `LoginDto`, and enabled global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`).
- **Password & Token Security:** Installed `bcrypt` (cost factor 12), `@nestjs/jwt`, `cookie-parser`, and `@nestjs/throttler` (v6.8.0). Added Zod startup validation (`min(32)`) for two separate secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`).
- **Endpoints Built & Verified:**
  - `POST /api/auth/register` (`201`, `409` duplicate email, `400` bad input, `429` rate limit)
  - `POST /api/auth/login` (`200`, generic `401`, sets `httpOnly` cookies, `429` rate limit)
  - `GET /api/auth/me` (protected by `JwtAuthGuard` + `@CurrentUser()`, `200` or `401`)
  - `POST /api/auth/refresh` (single-use rotation + atomic revocation + full-session reuse detection)
  - `POST /api/auth/logout` (idempotent token revocation + cookie clearing)
- **Live Security Attack Testing:** Tested and verified defenses against tampered JWT (`401`), expired JWT (`401`), replayed refresh token revoking even unused sibling tokens (`401`), missing cookie (`401`), SQL injection (`400` + Prisma parameterized `401`), and 10 rapid logins (`429` from attempt #6 onward).
- **API Collection:** Added Git-tracked Bruno collection in `bruno/claimvault/`.

### What I Learned
- **AuthN vs. AuthZ:** Authentication (`401`, who are you?) vs. Authorization (`403`, what are you allowed to touch?).
- **Password hashing:** Why fast hashes (SHA-256) fail for human passwords, how `bcrypt` embeds random salts (`$2b$12$<salt><hash>`) and uses cost factor 12, and why `bcrypt` caps input at 72 bytes.
- **JWT anatomy:** `header.payload.signature` — Base64 payload is readable (never store secrets!) but unforgeable without the server secret. Why two tokens (`15m` access + `7d` refresh) and two different signing secrets are essential.
- **Cookies & Flags:** Why `httpOnly` protects against XSS while `sameSite: 'lax'` + strict CORS protect against CSRF, why `refresh_token` is scoped to `path: '/api/auth'`, and why `clearCookie` must match the exact same `path`.
- **Refresh Rotation & Reuse Detection:** Single-use refresh tokens catch stolen sessions automatically and trigger a full-user token wipe; atomic `updateMany({ where: { id, revokedAt: null } })` closes concurrent race conditions.
- **NestJS pipeline:** Guards (`CanActivate`) + custom parameter decorators (`@CurrentUser`), `ValidationPipe` preventing Mass Assignment, `@Res({ passthrough: true })`, and `APP_GUARD` for `ThrottlerGuard`.

### Mistakes & Real Bugs Debugged
- **Stray folder outside `src/`:** Created `apps/api/users/users.service.ts` outside `src/`; moved cleanly into `apps/api/src/users/` to match `tsconfig.build.json` `rootDir: "./src"`.
- **Prisma schema review fixes:** Caught PascalCase singular model naming (`RefreshToken`), required back-relation on `User`, optional `?` placement (`DateTime?`, not `?DateTime`), `tokenHash` naming, and adding `@@index([userId])` since Postgres does not auto-index foreign keys.
- **Bruno JSON testing:** Spotted empty body sent from Params tab and strict JSON rejecting a trailing comma on the last property.

### Key Decisions & Why
- **`class-validator` + `class-transformer` for API DTOs (keeping Zod for env & frontend):** Works natively with NestJS's global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`) and future Swagger docs.
- **Direct `JwtAuthGuard` (`CanActivate`) instead of `@nestjs/passport`:** Zero extra Passport boilerplate; 25 transparent lines that are easy to reason about and explain in interviews.
- **Explicit `toPublicUser()` allow-list instead of `delete user.passwordHash`:** Guarantees newly added sensitive columns can never leak accidentally.
- **Unique `jti` UUID in refresh JWTs + SHA-256 DB hashing:** Prevents same-second login collisions on `UNIQUE(token_hash)` and makes a leaked `refresh_tokens` table useless.


---
# 22/12/2026
## Phase 3: Authentication Frontend (Next.js 16 + TanStack Query + React Hook Form + Zod)

### End-to-End Workflows Built

#### 1. Browser Login, Shared Cache & Protected Route Navigation
```text
[ Browser: /login ]  User submits Email + Password
     │
     ▼
1. React Hook Form + Zod (loginSchema)
   • Validates input in-browser in 0ms (no network call if invalid).
   • Sanitizes `?from=` redirect param (`startsWith('/') && !startsWith('//')`)
     to block Open Redirect phishing attacks.
     │
     ▼
2. useMutation ──► apiFetch('/auth/login', { credentials: 'include' })
   • NestJS sets 3 httpOnly cookies (`access_token` path `/api`,
     `refresh_token` path `/api/auth`, `auth_session` path `/`).
   • NestJS returns `{ user }` JSON (raw JWTs never touch browser JS).
     │
     ▼
3. queryClient.setQueryData(['auth', 'me'], data.user) ──► router.push('/dashboard')
   • Pre-warms TanStack Query cache so `/dashboard` renders user info immediately.
     │
     ▼
4. Next.js 16 `src/proxy.ts` (First UX Layer) + `DashboardLayout` (Client Guard)
   • `proxy.ts` checks `auth_session` cookie before rendering:
     - Guest on `/dashboard/*` ──► 307 Redirect to `/login?from=/dashboard`
     - Logged-in user on `/login` or `/register` ──► 307 Redirect to `/dashboard`
   • `DashboardLayout` + `DashboardPage` both call `useCurrentUser()`, sharing
     one cached `GET /api/auth/me` result with zero duplicate network requests.
```

#### 2. Silent Token Refresh & Single-Flight Concurrency Lock
```text
[ Multiple Components ]  Req 1 (/auth/me), Req 2, Req 3 all return 401 simultaneously
     │
     ▼
apiFetch() checks `!NO_REFRESH_PATHS.has(path)` ──► calls refreshAccessToken()
     │
     ├── Req 1 sees `refreshPromise === null`:
     │     Starts ONE `POST /api/auth/refresh` (`credentials: 'include'`)
     │     and stores the in-flight Promise in `refreshPromise`.
     │
     └── Req 2 & Req 3 see `refreshPromise !== null`:
           Wait on Req 1's exact Promise (0 extra refresh calls — prevents
           triggering Phase 2's backend Refresh Token Reuse Detection!).
     │
     ▼
Single `/auth/refresh` completes (`finally { refreshPromise = null }`)
     ├── 200 OK (new httpOnly cookies stored by browser):
     │     Req 1, Req 2, Req 3 each retry `performFetch()` at most ONCE ──► 200 OK!
     └── 401 Failed (7d session expired/revoked; backend `clearAuthCookies` wipes all 3 cookies):
           Throws `ApiError(401)` ──► `useCurrentUser` returns `null` ──► `router.replace('/login')`.
```

### What I Built
- **Typed Fetch Client (`apps/web/src/lib/api.ts`):** Built `ApiError` (`status` + parsed NestJS string/array `message`) and generic `apiFetch<T>` with `credentials: 'include'`, path normalization, conditional `Content-Type: application/json` (avoiding unnecessary CORS preflight `OPTIONS` on `GET` requests), and single-flight silent refresh on `401`.
- **TanStack Query Setup (`apps/web/src/components/QueryProvider.tsx`):** Wrapped `RootLayout` children in a `'use client'` `QueryProvider` (keeping `layout.tsx` a Server Component for `metadata`) using `useState(() => new QueryClient(...))` so caches are isolated per user/tab.
- **Zod v4 Validation Schemas (`apps/web/src/lib/validations/auth.ts`):** Authored `registerSchema`, `loginSchema` (using Zod v4 top-level `z.email()`), inferred form types (`RegisterInput`, `LoginInput`), and `PublicUser` / `AuthResponse` interfaces.
- **Register & Login Pages (`apps/web/src/app/register/page.tsx`, `apps/web/src/app/login/page.tsx`):** Built uncontrolled forms with `react-hook-form` + `zodResolver`, field-level validation errors, server error alerts, loading button states, `<Suspense>` around `useSearchParams()`, Open Redirect sanitization, and cache pre-population on login.
- **Current User Hook (`apps/web/src/hooks/useCurrentUser.ts`):** Wrapped `GET /api/auth/me` in `useQuery` (`['auth', 'me']`), returning `null` cleanly on `401` (guest state) while preserving `isError` for real network/5xx failures.
- **Next.js 16 Route Proxy (`apps/web/src/proxy.ts` + `auth_session` hint cookie in `apps/api/src/auth/auth-cookies.ts`):** Added a 7-day zero-secret `httpOnly` `auth_session` cookie (`Path: /`) alongside path-scoped JWT cookies (`/api` and `/api/auth`), and implemented Next.js 16's `proxy.ts` (`matcher: ['/dashboard/:path*', '/login', '/register']`).
- **Protected Dashboard Layout & Page (`apps/web/src/app/dashboard/layout.tsx`, `apps/web/src/app/dashboard/page.tsx`):** Built shared top navbar displaying user name/email, `useEffect` fallback redirect, offline retry card, and Logout `useMutation` clearing cookies + TanStack Query memory cache via `router.replace('/login')`.

### What I Learned
- **Cross-Origin Cookie Mechanics:** Why `fetch` requires `credentials: 'include'` paired with backend CORS `{ origin: 'http://localhost:3000', credentials: true }`, how browser cookie `Path` scoping (`/api` vs `/api/auth` vs `/`) controls which URLs receive cookies and show them in DevTools, and why `document.cookie` returns `""` for `httpOnly` tokens.
- **Controlled vs. Uncontrolled Forms:** Why `React Hook Form` (uncontrolled inputs via refs) avoids full-form re-renders on every keystroke compared to plain `useState`, and why client Zod validation is for instant UX while backend NestJS DTO validation is the real security boundary.
- **TanStack Query Server State:** Queries (`SELECT`, cached & deduplicated across Navbar and Dashboard by key `['auth', 'me']`) vs. Mutations (`INSERT/DELETE`, tracking `isPending`/`error` and updating/clearing cache on login & logout).
- **Silent Refresh Race Condition:** How parallel `401` responses calling single-use `/auth/refresh` simultaneously would trigger backend Refresh Token Reuse Detection and revoke the user's entire session — solved with a module-level single-flight `refreshPromise` lock.
- **Layered Route Protection & Next.js 16 `proxy.ts`:** Next.js 16 renamed `middleware.ts` to `proxy.ts`; `proxy.ts` is purely a fast UX redirect layer, while NestJS `JwtAuthGuard` provides cryptographic authorization.
- **Production Third-Party Cookie Architecture:** Why `vercel.app` + `onrender.com` turns API cookies into cross-site third-party cookies blocked by Brave/Safari, and the two production fixes: same parent custom domain (`app.claimvault.in` + `api.claimvault.in`) or Next.js `rewrites()` proxying `/api/*`.

### Mistakes & Real Bugs Debugged
- **Cookie `Path` Visibility in Brave DevTools & Next.js Proxy:** Observed live in Brave DevTools that `access_token` (`Path: /api`) and `refresh_token` (`Path: /api/auth`) were invisible on `localhost:3000/dashboard` and `localhost:4000/`, appearing only on `/api/auth/me`. Solved 7-day Next.js route detection without widening JWT cookie paths by adding a zero-secret `auth_session` hint cookie (`Path: /`) cleared automatically on logout or failed refresh.

### Key Decisions & Why
- **Next.js 16 `src/proxy.ts` instead of deprecated `src/middleware.ts`:** Follows current Next.js 16.5 conventions with zero build deprecation warnings and works cleanly with `cacheComponents: true`.
- **Single-flight `refreshPromise` + `NO_REFRESH_PATHS` allow/deny design in `apiFetch`:** Centralizes silent refresh in one ~95-line zero-dependency wrapper, avoids refreshing on `401` login failures, prevents infinite loops, and protects single-use refresh rotation from concurrent races.
- **Clearing TanStack Query cache + `router.replace('/login')` on Logout:** Prevents shared household devices from flashing the previous user's cached data or navigating back to `/dashboard` via browser Back history.


---
## 24/12/2026
## Phase 4: Items, Vaults and the Design System

### What Was Built
- Add, view, search, filter, sort, edit and delete items, in the API and the web app.
- **Vaults:** items belong to a vault. Every user gets a personal vault at sign-up, and existing users got one in the migration. The tables and permission checks for family vaults are ready; creating and joining them is Phase 4B.
- The ClaimVault design system in light and dark, a landing page, and the health check moved to `/status`.

### Files and Modules Added
- **`apps/api/src/vaults`**: lists a user's vaults and checks membership.
- **`apps/api/src/items`**: `GET/POST /items`, `GET /items/brands`, `GET/PATCH/DELETE /items/:id`.
- **`apps/api/src/common/today.ts`**: today's date in India, used to reject future purchase dates.
- **`apps/api/src/configure-app.ts`, `apps/api/test`**: tests run the real app setup on a separate `claimvault_test` database.
- **`apps/web/src/components/ui`**: design tokens, components, icons and page layouts.
- **`apps/web/src/hooks/useItems.ts`, `ItemForm`, `ItemLoader`**: item requests, the shared add/edit form, and loading/missing/error states.

### Decisions & Why
- **Vault ownership, not user ownership:** one person needs private and family items kept separate. Rejected adding it later, which would change every ownership check.
- **404 for items in other people's vaults:** 403 would confirm the item exists.
- **Offset pagination:** works with every sort and suits household-sized lists. Rejected cursors as extra complexity.
- **ILIKE search with no extra index:** the vault index narrows rows first (0.2 ms in a 100,000-item table). Rejected `pg_trgm` and full-text search.
- **Permanent delete:** simpler and more private than soft delete, but there is no undo.
- **General rate limit raised from 60 to 300 requests a minute per IP:** live search and families share one connection. The stricter sign-in limits are unchanged.

### Problems & Fixes
- **`PATCH { "name": null }` would skip validation** and fail in the database: fixed with `skipNullProperties: false`.
- **Abandoned forms came back filled in**, because Next.js keeps visited pages alive but hidden. Passwords could have stayed too. Fixed with `ResetOnLeave`.
- **Two "show password" buttons in Edge:** hid the browser's own.

### Test Results
- API: 51 e2e and 2 unit tests pass, including access between accounts and family delete permission.
- Browser run in Edge at phone and desktop size, light and dark: sign-up to delete, API offline, and a second account. All passed.
- axe WCAG A/AA rules: no violations on 10 pages in both themes. Typecheck, lint and production build pass.

### Open Issues
- The browser checks were run by hand-written scripts that are not in the repo. A permanent Playwright test comes in Phase 11.
- Every item shows "No warranty" until warranties arrive in Phase 6.
- The browser's own Back button does not warn about unsaved changes; the app's links and closing the tab do.
- Not tested on a real phone, in Safari or Firefox, or with a screen reader.
- CORS allows only `http://localhost:3000`. This must become a setting before deployment.


---
## Phase 4B: Family Vaults

### What Was Built
- Create, join, rename, leave and delete family vaults. Invite with a code or link, allow a member to delete, remove a member.
- First sign-in asks "Just me" or "My family". Home and Items have a vault switcher, and Add item asks which vault.
- Invite links survive signing up and signing in.
- After Phase 4 feedback: wide screens are centred, Profile has a light/dark setting, and dashboard pages render before the account loads.

### Files and Modules Added
- **`apps/api/src/vaults`**: vault, invite and member endpoints, `invite-code.ts`, DTOs.
- **Migration `add_vault_invites`**: `invite_code` (unique) and `invite_expires_at` on `vaults`.
- **`apps/web/src/hooks/useVaults.ts`, `VaultSwitcher`**, pages under `/dashboard/vaults`, `/dashboard/join` and `/dashboard/welcome`.
- **`apps/web/src/lib/theme.ts`, `AppearanceRow`**: the light/dark setting.

### Decisions & Why
- **One active code per vault, 7 days:** simple to understand and cancel. Rejected an invites table until several codes or a history are needed.
- **Code or link instead of email invites:** families share on WhatsApp, and email arrives in Phase 7. The cost: anyone holding the code can join, so the owner sees who joined.
- **Removing a member also cancels the code**, or they could rejoin at once.
- **The owner can't leave:** the vault would have nobody to manage it.

### Problems & Fixes
- **Invite end date showed "NaN":** the date helper expects a plain date, not a timestamp. Found by looking at screenshots, and now checked in the browser script.
- **Hydration mismatch on Profile:** the user could be loaded before React took over that part of the page. `useCurrentUser` now waits for hydration.
- **"1 Insight" in development:** the dashboard layout hid pages while the account loaded.

### Test Results
- API: 69 e2e and 4 unit tests pass, including owner, member and stranger access to every owner action.
- Browser (Edge): a two-person flow from invite to removal, plus the Phase 4 flow again. axe found no WCAG A/AA problems on 8 pages.

### Open Issues
- Ownership can't be handed to another member yet.
- Join against cancel at the same moment is protected by a row lock, but that exact timing has no test.


---
## Phase 5: Item Photos in S3

### What Was Built
- Photos of the receipt, warranty card, product or anything else on every item: add from camera or gallery, view full screen with zoom, save, delete.
- Files go straight between the browser and a private S3 bucket through links that expire. The API decides who gets a link and checks each file after upload.
- Files are removed from S3 when their photo, item, vault or account is deleted.
- The newest product photo is the item's picture in lists.

### Files and Modules Added
- **`apps/api/src/photos`**: `GET/POST /items/:itemId/photos`, `POST .../:id/complete`, `DELETE .../:id`.
- **`apps/api/src/storage`**: `StorageService` (the only code that knows S3) and `FileCleanupService`.
- **Migration `add_item_photos`**: `item_photos`, `deleted_files` and the trigger that fills it.
- **`apps/web`**: `ItemPhotos`, `AddPhotoSheet`, `PhotoViewer`, `usePhotos`, `lib/photo-file.ts`.

### Decisions & Why
- **Presigned uploads:** photos never pass through the API. Rejected sending them through the API (slow, double traffic) and storing them in PostgreSQL (huge backups). The cost is a second "complete" request.
- **The link fixes size, type and key, and works for one file only** (`If-None-Match`), so S3 itself refuses anything else.
- **A database trigger records deleted files:** cascades delete photo rows without running our code. Rejected collecting keys in every delete function, because one forgotten place leaves private bills behind.
- **Photos are shrunk to JPEG in the browser:** faster on mobile data, and it removes the hidden location. Rejected doing it on the server, which would need the file to pass through it.
- **View links are signed on 5-minute steps**, so the address stays the same and the browser can reuse the photo.

### Problems & Fixes
- **S3 answers 403 for a missing file**, because the key may not list the bucket. Both 403 and 404 now mean "not there".
- **Zooming drifted off-centre** when a photo was shorter than the screen, and **focus was lost when the viewer closed**. Both found by the browser checks.
- **The dev API kept an old Prisma client:** the watcher read it while it was being written. Running `npx prisma generate` again fixed it.

### Test Results
- API: 91 e2e and 4 unit tests pass, with a fake S3. They cover strangers, members, wrong files, S3 being down and unfinished uploads.
- Browser (Edge) with the real bucket: 45 checks pass, including failed and cancelled uploads, touch gestures, expired links, and files gone after deleting an item or vault. Phase 4 and 4B flows pass again.
- axe found no WCAG A/AA problems on the photo screens, light and dark. Typecheck, lint and production build pass.

### Open Issues
- Only photos: a PDF invoice from an online shop can't be added yet.
- A view link works for anyone who has it until it expires (10 minutes at most).
- Files are checked by size and first bytes, not scanned for viruses.
- Not tested on a real phone. HEIC photos depend on the browser being able to open them.
- The bucket's CORS rule and the web address must be updated at deployment. AWS access ends on 27/03/2027, so files must be moved before then.


---
## Phase 6: Warranties and the Expiring-Soon Dashboard

### What Was Built
- A standard and an extended warranty per item, with provider, dates, coverage and claim phone number.
- Status worked out from the end date: active, expiring soon (30 days or less), expired, no warranty.
- Home shows what ends next, a count per status and the items expiring soon. Items can be filtered by status and start with what ends first.
- Call to claim phones the company whose warranty covers today.

### Files and Modules Added
- **`apps/api/src/warranties`**: `POST /items/:itemId/warranties`, `PUT` and `DELETE .../:id`.
- **`apps/api/src/items`**: `warranty-status.ts`, `GET /items/summary`, the `warranty` filter and `sortBy=warrantyEnd`.
- **`apps/api/src/common`**: `dates.ts` (was `today.ts`) and `transforms.ts`.
- **Migration `add_warranties`**: `warranties` and `items.warranty_end`.
- **`apps/web`**: `WarrantyForm`, `WarrantyCard`, `EndsNextCard`, `useLeaveGuard` (moved out of `ItemForm`), `lib/today.ts`.

### Decisions & Why
- **The status is never stored:** it changes as days pass. Rejected a status column with a nightly job, which is wrong whenever the job fails.
- **`items.warranty_end` is stored**, because lists sort and page by it. It changes only in one function, in one transaction, with the item row locked.
- **One warranty of each type**, enforced by a unique index, so two people saving at once can't create a duplicate.
- **"Ending first" is two queries joined:** covered items by soonest end, then expired ones by most recent, then none. One `ORDER BY` can't do both directions.
- **`PUT` for warranties:** the two dates depend on each other, so both are always sent.

### Problems & Fixes
- **Two dates for "today":** the web kit used the device's date, the API used India's. Both now use India's.
- **A browser check failed on Delete item:** the Next.js development badge covered the button. It is not in the production build, so the check now hides it.

### Test Results
- API: 115 e2e and 4 unit tests pass, including the 30/31-day edges, simultaneous adds and paging with six page sizes.
- With 100,000 items, the list and count queries use the new index and take under 0.5 ms.
- Browser (Edge): 46 warranty checks pass, and all earlier flows pass again. axe found no WCAG A/AA problems, light and dark. Typecheck, lint and production build pass.

### Open Issues
- A gap between the standard and extended warranty counts as covered in the countdown.
- An item can't have a third cover, such as insurance.
- Nothing notifies the user yet. That is Phase 7.
- Not tested on a real phone.

---
## Phase 7: Warranty Reminders

### What Was Built
- A scan every day at 9:00 India time that finds warranties ending in 30, 7 or 1 day, and emails every member of the vault.
- Alerts page: reminders already sent, those coming up, and a count of unread ones on the tab.
- Notification settings per person: email on or off, and which days.

### Files and Modules Added
- **`apps/api/src/reminders`**: `ReminderSenderService` (scan and send), `RemindersProcessor` (BullMQ worker), `RemindersService`, the email template and `GET /reminders`, `POST /reminders/:id/read`, `POST /reminders/read-all`, `GET` and `PATCH /reminders/settings`.
- **`apps/api/src/email`**: `EmailService`, the only code that knows about Resend.
- **Migration `add_reminders`**: `reminder_logs`, `users.remind_by_email`, `users.reminder_days`.
- **`apps/web`**: the Alerts and Notifications pages and `useReminders`.
- **New settings**: `RESEND_API_KEY`, `EMAIL_FROM` and `WEB_URL`, which replaces the fixed CORS address.

### Decisions & Why
- **A row is written before the email is sent**, with a unique key of user, item, end date and days before. Scanning twice changes nothing, and a renewed warranty gets new reminders.
- **PostgreSQL holds the truth, Redis only the work.** Every scan queues all rows that are still pending, so losing Redis loses no reminder.
- **At least once, plus an idempotency key.** An email and a database write can't share a transaction. Resend ignores a repeat with the same key for 24 hours.
- **The job holds only an id.** The worker checks again that the reminder is still wanted and still true.
- **Up to two days late is allowed**, so a day of downtime doesn't lose a reminder. The email shows the real days left.
- **`fetch` instead of the Resend SDK:** it is one request.
- **Every member of a family vault is reminded**, each by their own settings.

### Problems & Fixes
- **A retry on the next day has other text ("6 days left")**, and Resend answers 409 for the same key. It means the first email went out, so it counts as sent.
- **Without Redis the log filled up:** BullMQ prints each failed connection in full when nobody listens. The worker now logs one line instead.
- **Tests could have shared the development queue.** They now use Redis database 1.

### Test Results
- API: 154 e2e tests pass, 39 of them new: parallel scans, retries, lost Redis data, refused addresses, renewed warranties, and members who left. Unit tests cover the email text, HTML escaping and Resend's answers.
- Browser (Edge): the new alerts and settings flow passes, and so do the item, vault and warranty flows. The API also starts and answers without Redis.
- Typecheck, lint and production build pass.

### Open Issues
- Real sending through Resend was checked on 25 Dec 2026 with its test sender. Without a verified domain, only the Resend account's own address can receive reminders.
- Phone notifications are in the design but need the installable app (Phase 10).
- One email per item, always at 9:00 India time. No one-click unsubscribe, and no check that an email arrived.
- If Redis is wiped, the daily scan is planned again only when the API restarts.

---
## Phase 8: Service History

### What Was Built
- A history of repairs, services and claims for each item: date, what was done, cost, service centre and a bill photo.
- Adding, editing and deleting records, with the same vault permissions as items.

### Files and Modules Added
- **`apps/api/src/services`**: `GET` and `POST /items/:itemId/services`, `PUT` and `DELETE .../:id`.
- **`apps/api/src/common`**: `validators.ts` (money, not in the future) and `moneyToString`, moved out of the item DTO.
- **Migration `add_service_records`**: `service_records`, `item_photos.service_record_id` and the photo type `SERVICE_BILL`.
- **`apps/web`**: `ServiceHistoryCard`, `ServiceForm`, `useServices` and the two form pages.

### Decisions & Why
- **The bill is uploaded before the record is saved**, so an upload error shows while the form is still open. Saving links the two in one transaction.
- **The link is a conditional update.** The photo must belong to the item, be a finished bill and be free. Otherwise nothing is saved.
- **A bill that was never saved is deleted after 24 hours** by the existing hourly cleanup.
- **Bills reuse `item_photos`**, but stay out of the photo tabs and the limit of 20 photos.
- **Removing or replacing a saved bill needs delete permission**, because otherwise an edit could get around it.

### Problems & Fixes
- **On phones the design puts the history after the details**, while on wide screens it is in the left column. CSS order solves it without rendering it twice.

### Test Results
- API: 188 e2e tests pass, 34 of them new: permissions, bills of other items, two saves at once, cleanup and files removed from storage. The 22 unit tests pass too.
- Browser (Edge) with the real bucket: 26 checks for service history, and the photo (31) and warranty (27) flows again.
- Typecheck, lint and production build pass.

### Open Issues
- One bill photo per record, and no paging.
- A claim isn't checked against the warranty dates.
- If two people edit the same record, the last save wins.

## Phase 9: Receipt Scanning (OCR)

### What Was Built
- Scan receipt on the add form: a camera that takes the photo by itself, or a photo from the gallery. The form is then filled in, and the photo becomes the item's receipt.
- Details that were hard to read are marked and come first. The user confirms or changes them.

### Files and Modules Added
- **`services/ocr`**: a private Python service (FastAPI, OpenCV, PaddleOCR) with `POST /read` and `GET /health`, started by Docker Compose.
- **`apps/api/src/receipts`**: `POST /receipts/scan`, with sign-in, a limit of 10 a minute and 8 MB, and a timeout. New setting `OCR_URL`.
- **`apps/web`**: `ReceiptScanner`, `useBillCamera`, `lib/receipt.ts`, and the filled and "please check" states in `ItemForm`.

### Decisions & Why
- **A separate service:** reading takes seconds of processor time and about 550 MB of memory. It must not slow down or crash the API.
- **Rules instead of a language model** to find the details: they never invent a value, they can be tested, and bills stay on our own machine.
- **Each field says whether it is sure.** A wrong date that looks right would give a wrong warranty reminder.
- **Scanning saves nothing.** The photo waits in the browser until the item exists, so there is nothing to clean up.

### Problems & Fixes
- The English-only model read ₹38,990 as 738,990 with 98% confidence. The general model knows the rupee sign. Prices with commas in the wrong place are also marked as unsure.
- PaddlePaddle 3.3 crashes with its oneDNN speed-up on this processor, so it is off.
- The corners and the button of the camera were invisible because of a colour name that doesn't exist in the app. Found in a screenshot, now covered by a check.

### Test Results
- OCR service: 52 tests pass, with real readings of ten badly photographed sample bills.
- API: 199 e2e tests pass, 11 of them new, and the 22 unit tests.
- Browser (Edge, fake camera, real OCR service and bucket): the scan flows pass, with accessibility checks. The item (25), photo (31) and service history (26) flows pass again.
- Typecheck, lint and production build pass.

### Open Issues
- Tested with drawn bills only, not with paper ones, and not on a real phone. The camera light is untested.
- One item per bill, and no Hindi or handwriting.
- The OCR service must stay on a private network in production.

## Phase 10: Installable App, Notifications and Barcodes

### What Was Built
- ClaimVault can be installed, with its own icon. On iPhones, the steps are shown.
- Without internet the app opens and shows items that were opened before, with their photos. Adding and editing wait for a connection.
- Warranty reminders as notifications on each device where they are turned on.
- Scan barcode fills in the serial number or IMEI.

### Files and Modules Added
- **`apps/api/src/push`**: `GET /push`, `PUT /push/subscription`, `POST /push/subscription/remove`, and sending with `web-push`.
- **`apps/web/public/sw.js`**: the service worker, for notifications and offline reading.
- **`apps/web`**: the manifest and icons, `PushSwitch`, `InstallRow`, `OfflineGuard`, `BarcodeScanner`, and `ScannerDialog`, which the receipt scanner now shares.

### Database Changes
- New table `push_subscriptions`: one row for each device.
- `reminder_logs.push`: how far the notification got. The enum `reminder_email` is now `reminder_delivery`.

### Decisions & Why
- **Email and notification are separate jobs**, so trouble with one never repeats the other.
- **Only the push services of Google, Mozilla, Microsoft and Apple are accepted**, as our server sends requests to these addresses.
- **Network first:** saved copies are only used without a connection, and are deleted at sign-out.
- **`zxing-wasm` for barcodes**, because Safari and Firefox can't read them. It is served by us and loaded on demand.

### Problems & Fixes
- Data of the first visit, and the second half of item pages, were not saved for offline use. Both are now.
- The offline message stayed after the connection came back. The app now asks again.
- The product code on a box is easily mistaken for the serial number. It is recognised and explained.

### Test Results
- API: all e2e tests pass (16 new), and all 47 unit tests (25 new).
- Browser (Edge, production build): offline reading (12 checks), barcodes with a fake camera (11), notifications and installing pass.
- A real notification arrived in Edge through Microsoft's push service.
- The earlier flows pass again: items, vaults, photos, warranties, reminders, service history and receipts.

### Open Issues
- Not tested on a real phone. Phones need https, which comes with Phase 11.
- No editing without a connection.
- Changing the VAPID keys turns notifications off on every device.

## Reading Bills on the User's Device

### What Changed
- Scan receipt now reads the bill in the browser, in a worker. The photo is no longer sent to our server for reading. It is still saved with the item.
- When a photo is blurred, or the name or price is missing, the user can scan again, use what was found, or type the details.
- Values from an unclear photo are always marked "please check".

### Decisions & Why
- **Free hosting:** the Python OCR service ran out of memory at 512 MB, the size of a free server.
- **Models:** PP-OCRv6 tiny finds the text and PP-OCRv6 small, compressed to 8 bits, reads it. On 40 public receipt photos this mix read more words than with the small finding model (94.7% against 92.3%).
- **One thread:** more needs special headers that can block photos from storage.
- The rules in `apps/web/src/lib/bill` are those of `services/ocr`, tested with the same readings. The service and `POST /receipts/scan` are kept, but the app doesn't use them.

### Open Issues
- The first scan downloads about 20 MB.
- Not tested on a real phone, in Safari, or with real Indian paper bills.

---
## Phase 11: Free Hosting

### What Was Built
- **`render.yaml`**: creates the API and Redis on Render's free plan and runs the migrations at the end of each build.
- **Web app passes `/api` on** (`apps/web/src/proxy.ts`), so the sign-in cookies belong to one site.
- **Sign-in limits per visitor** (`VisitorThrottlerGuard`): the visitor's address only counts together with a secret shared by the web app and the API.
- **`/wake`**: called daily by Vercel, so a sleeping API still sends the reminders. Opening the sign-in page wakes it too.

### Bug Fixed
- The service worker compared whole addresses with the API address, so the short `/api` would have turned offline reading off without an error.

### Tested
- 219 API e2e tests, 4 of them new. The build and start commands in Linux containers with 512 MB and 0.1 CPU, and the web app in a browser on top of that.
- The live site (https://claim-vault-iota.vercel.app) in a browser: sign-up, items, offline reading, photo upload, scanning a bill, and the sign-in limit with faked addresses.

### Open Issues
- Not tested on a real phone, and the daily call of `/wake` by Vercel has not been seen yet.
- The first visit after a quiet time can take about a minute.

## Phase 12: Confirming Emails and Forgotten Passwords

### What Was Built
- **Confirm your email:** registering sends a link that works for 7 days. Reminder emails only go to confirmed addresses, so nobody can make ClaimVault email a stranger. Alerts and Notifications say so and can send another link.
- **Forgot your password:** a link from the sign-in page that works once, for 1 hour. A new password signs out every device and turns off their notifications.
- **`email_links`** table and `EmailLinksService`: one link per user and purpose, stored as a hash, at most one email a minute.
- **`buildEmail`**: the layout of the reminder email, now shared by all emails.

### Decisions & Why
- **Signing in works without confirming.** Without an own domain, Resend only delivers to the account's owner, so everyone else would be locked out.
- **The page asks for a tap** before confirming, because some email programs open every link to check it.
- **"Forgot password" always answers the same**, before the email is sent, so it doesn't tell who has an account.
- **A reset deletes the refresh tokens** instead of revoking them. A revoked token that comes back signs out every device, so an old laptop could have kept signing out the new session.

### Tested
- 235 API e2e tests, 16 of them new, and 47 unit tests. The whole flow in a browser against a production build, with a stand-in for Resend.

### Open Issues
- Existing accounts start unconfirmed and get no reminder emails until they confirm.
- Without an own domain, only the Resend account's owner receives these links.
- After a reset, an old device keeps working for up to 15 minutes, until its access token ends.
- Registering still says when an email is already taken.

### Added Later: Test Notification
- **Send a test notification**, under Notifications once Phone notification is on. It goes straight to that one device (`POST /push/test`), so nobody has to wait for a real reminder to see if it works.
- 3 more e2e tests (238 in all). In Edge, one arrived through the real push service in about a second. Not tried on a phone yet.
- **Found on a real phone:** the switch was on, but the phone still blocked the installed app. The phone has its own setting, and a website can't see it. **Nothing arrived?** now gives the steps, and dismissing the permission question is explained too.
- **Brave can't register for push by default:** `subscribe()` fails with "push service error", even with permission. The switch only said "That wasn't saved". It now names the Brave setting. Checked in Brave, and Chrome and Edge register fine.
- **The switch could stay grey forever** (seen on a Samsung phone): some browsers never answer when asked to connect. It now says what it waits for, and gives up after 20 seconds with help. The permission question has the same limit, as some phones never show it.
- **Installed on Android, the test said "sent" but nothing came.** From Chrome's source: an installed app has its own Android permission. Chrome copies it over the website's when the app opens, and drops notifications for an app that isn't allowed, without an error. Our switch only checked for "denied", so it stayed on when the answer was "not asked yet". It now turns off and asks again. Reproduced and fixed in Edge with a simulated permission; not confirmed on a phone yet.
- **That was only part of it.** Repeated on an Android 16 emulator with Chromium 162 and an app shell built from Chrome's source (Google's own package needs a Google account to install). "Sent" with nothing shown happens in two ways:
  - **The app isn't allowed.** Chrome drops the message, and then deletes the push subscription. Allowing the app later doesn't bring the subscription back. ClaimVault now remembers who turned it on and connects again by itself, Home says when notifications stopped, and the test checks that a notification appeared before it says "sent".
  - **Only the app's notification category is off.** Chrome still reports the notification as shown, so a website can't detect this. "Nothing arrived?" now says to turn on every switch.
- After allowing the app in Android's settings, it has to be closed fully and opened again before Chrome notices.
- With the fix, notifications arrived in the installed app when open, in the background and locked. On the user's phone it still said "sent" with nothing shown, although the app was allowed.
- **Chrome now shows the notifications itself.** The manifest's scope is `/dashboard` instead of `/`, so it no longer covers the service worker. Chrome then doesn't pass notifications to the installed app, the step where they get lost. On the emulator they arrive even with the app's own notifications blocked, and a tap opens the app. The cost: they are labelled Chrome, and signing in inside the app shows a small address bar. Installed apps have to be installed again to get this. Not checked on an iPhone.
- **Confirmed by the user on 27 Dec 2026:** after installing the app again, the notification appears.
- **The test button is removed**, as planned: `POST /push/test`, its row, 3 e2e tests (235 left) and the Bruno request. The help stays, now as **Notifications not arriving?**
