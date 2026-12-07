# Engineering standards

Production-grade code only. Read `docs/status.md` (what exists) and `docs/architecture.md`
(how it fits) before starting work. Apps: `apps/bd` = `@ums/backend`, `apps/fd` = `@ums/frontend`,
`packages/shared` = `@ums/shared`.

## No duplication — one source of truth

- **Contracts live in `packages/shared`.** Request/response shapes, enums, Zod schemas, money
  helpers and design validation are defined once there and imported by both apps. Never
  re-declare a type or schema that the other side also needs.
- **Rules that both sides enforce use one function** (e.g. `validateDesignAgainstConfig`).
  The server is always authoritative: it re-validates and re-prices everything the client sends.
- **Frontend URLs come from `apps/fd/src/lib/routes.ts`**; API calls go through `lib/api`.
  No hand-built paths or bare `fetch` in components.
- Before writing a helper, search for an existing one. Extract when the same logic appears a
  second time, not "maybe later".

## Backend (`apps/bd/src`)

- `modules/<domain>/{routes,controller,service}`: routes wire middleware, controllers parse
  input with shared Zod schemas, services own business rules and all Prisma access.
- Errors: throw `AppError` from `utils/errors.ts`; the error middleware renders the
  envelope. No ad-hoc `res.status(...).json({error})`.
- Multi-step writes (stock, orders, publishing) run in a transaction; money is integer minor
  units; mutations from admin are audit-logged; endpoints that change state are idempotent
  where a retry is plausible.
- Schema changes go through a Prisma migration. Never `prisma migrate reset` the dev database.

## Frontend (`apps/fd/src`)

- Next.js here differs from training data — read `node_modules/next/dist/docs/` before using
  an API you are unsure of (see `apps/fd/AGENTS.md`).
- Domain code under `features/<domain>`; shared UI in `components`; nothing product-specific is
  hard-coded — it comes from the published configuration snapshot.
- Styling uses the UFE tokens in `src/app/globals.css` (from Figma "00 Foundations"): colour
  utilities (`bg-canvas`, `text-fg-secondary`, `bg-brand`…), one `type-*` class per text style,
  the default 4px spacing scale. No hex values, arbitrary px sizes or `neutral-*` greys in
  components. Preview tokens at `/styleguide` (dev only).

## Definition of done

1. `pnpm typecheck && pnpm lint && pnpm test` pass (and the relevant Playwright spec for UI work).
2. New behaviour has a test at the right level (shared → Vitest, API → Supertest, UI → Playwright).
3. No secrets, `.env`, uploaded `storage/` or raw licensed models committed.
4. `docs/status.md` updated when a feature lands or a limitation is found.
