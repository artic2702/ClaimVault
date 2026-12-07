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
