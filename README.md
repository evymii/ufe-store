# University Merchandise Store — 3D Customisation Platform

Monorepo (pnpm workspaces):

| Path              | What                                                                    |
| ----------------- | ----------------------------------------------------------------------- |
| `apps/fd`         | Next.js 16 (App Router) storefront, 3D editor (R3F/Drei) and admin UI   |
| `apps/bd`         | Express 5 REST API, Prisma + PostgreSQL, JWT cookie auth, asset storage |
| `packages/shared` | Zod schemas, enums, DTOs, design-document schema & validation           |
| `docs`            | Architecture, decision records, 3D model guidelines, status             |

## Prerequisites

Node.js 22+, pnpm 9 (`corepack enable`), PostgreSQL 14+.

## First-time setup

```bash
pnpm install
createdb ums_dev && createdb ums_test           # or via your Postgres tool

cp apps/bd/.env.example apps/bd/.env   # set DATABASE_URL, JWT_SECRET (openssl rand -hex 32), ADMIN_USERNAME, ADMIN_PASSWORD
cp apps/fd/.env.example apps/fd/.env.local

pnpm db:migrate        # apply Prisma migrations
pnpm db:seed           # admin account, categories, colours, fonts (`-- --demo`: demo catalogue, empty DBs only)
pnpm --filter @ums/backend models:sync   # publish the 3D models in apps/fd/public/<garment>/ (raw files, git-ignored)
```

## Run

```bash
pnpm dev               # API + web together
pnpm dev:backend       # API only   (http://localhost:$API_PORT/api)
pnpm dev:frontend      # web only
```

The web app starts on the **first free port between 3000 and 3005** (it prints the URL and
writes it to `apps/fd/.dev-port`; Playwright reads that file). Force a port with
`PORT=3002 pnpm dev:frontend`, or change the range with `PORT_RANGE=3000-3010`. The API's
`CORS_ORIGINS` allows all six ports by default.

> On the original development machine port 4000 is held by a separate PostgreSQL service
> (`/Library/PostgreSQL/18`), so the local API runs on **4100** (`API_PORT` in `apps/bd/.env`).

Staff sign-in: `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `apps/bd/.env` (applied on every API start) → `/admin/login`.

## Quality

```bash
pnpm typecheck         # all workspaces
pnpm lint
pnpm test              # shared (Vitest) + frontend (Vitest/RTL) + backend (Vitest/Supertest against ums_test)
pnpm build             # backend bundle (tsup) + Next.js production build
pnpm --filter @ums/frontend test:e2e   # Playwright; needs `pnpm dev` running + seeded DB
```

Backend tests use the separate `ums_test` database (override with `TEST_DATABASE_URL`); setup only
applies migrations and tests create uniquely-named data, so nothing is wiped.

## Regenerating the reference hoodie

```bash
pnpm --filter @ums/backend generate:hoodie   # writes apps/bd/prisma/seed-assets/hoodie.glb and validates it
```

See [docs/status.md](docs/status.md) for what is implemented vs. pending, and
[docs/architecture.md](docs/architecture.md) for how the pieces fit.
