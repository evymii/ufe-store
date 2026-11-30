# Implementation status

_Last updated: 2026-11-24 — landing page redesign._

## Done and verified

| Area                 | Notes                                                                                                                                                                                                                                                                                                                                                 | Verified by                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Monorepo foundation  | pnpm workspaces; independent `dev/build/start/lint/typecheck/test` per app; root orchestration                                                                                                                                                                                                                                                        | `pnpm typecheck/lint/test/build`               |
| Database             | Full relational schema (all core entities incl. commerce tables), migrations, idempotent seed                                                                                                                                                                                                                                                         | migrate + seed                                 |
| Auth                 | Register/login/logout/me, bcrypt, JWT httpOnly cookie, roles, rate limits                                                                                                                                                                                                                                                                             | Supertest                                      |
| Admin CRUD           | Categories, colours, logos (upload/replace/tint colours/publish), fonts (upload/replace/preview/publish), 3D models (upload, validation report, versioned replace, preview), products (details, status, variants/stock, gallery images), inventory overview, customers (read), audit log                                                              | Supertest vertical slice + browser screenshots |
| Customisation config | Model assignment, tool toggles, limits, zone CRUD (meshes, palettes, default), placement-region CRUD with on-model UV preview, logo/font/colour assignments, publish checks, versioned publish, release history                                                                                                                                       | Supertest + browser                            |
| Storefront           | Home (3D hero, GSAP/Lenis motion, reduced-motion aware), shop (search, category, sort, pagination), product detail (gallery/3D, sizes & availability, Customise CTA)                                                                                                                                                                                  | Playwright                                     |
| 3D editor            | Zone colours, logo placement with hover ghost + highlighted allowed regions, text (approved fonts, colour, size, spacing, line height, alignment, multi-line), move (drag), size, rotation, opacity, duplicate, delete, lock, hide, layer order, undo/redo (coalesced), camera presets, keyboard shortcuts, touch layout, WebGL context-loss recovery | Vitest + Playwright (desktop + mobile)         |
| Persistence          | Server save (versioned), reopen, account list, delete; server autosave for saved designs; local recovery draft (offered after refresh/sign-in round-trip)                                                                                                                                                                                             | Playwright                                     |
| Guest checkout       | Browser cart (localStorage), plain or customised lines; server re-prices and re-validates designs (`POST /api/cart/quote`); checkout with contact + shipping details, no account (`POST /api/orders`, idempotent, oversell-proof stock decrement); confirmation + lookup by number + email | Supertest + Playwright |
| Admin orders         | Staff sign-in at `/admin/login` by username (not linked from the store); order list (status filter, search), detail with design spec for production, status workflow with history/notes, manual "mark paid" payment record, restock on cancel/refund before production; dashboard order tiles | Supertest + Playwright |
| Landing page         | Interactive hero (pick garment + colour from the published config, live 3D recolour, hands both to the editor via `/editor/<slug>?color=<id>`), category tiles, how-it-works, featured, guest order tracking; API-driven header nav with mobile menu; footer link columns; all storefront URLs built via `src/lib/routes.ts` | Vitest + Playwright (`e2e/landing*.spec.ts`) |
| Validation           | Design rules enforced identically client-side and server-side (regions/UV bounds, capacity, sizes, permitted colours/fonts/logos, text limits)                                                                                                                                                                                                        | Vitest + Supertest                             |

## Pending (by phase)

- **Phase 2 – real garment model:** replace the procedural reference hoodie with a Blender model
  (see `3d-model-guidelines.md`); profile FPS/draw calls on target desktop + mid-range mobile
  hardware (only SwiftShader headless runs have been done so far).
- **Phase 6 – commerce (remaining):** online payments + webhooks (orders currently wait in
  "Awaiting payment" until an admin marks them paid), order emails, shipping/tax rules
  (`SHIPPING_FLAT_FEE` env, tax 0), a 3D preview of ordered designs in the admin.
- **Before launch:** replace the temporary admin credentials (`SEED_ADMIN_USERNAME` /
  `SEED_ADMIN_PASSWORD` in `apps/bd/.env`, applied by `pnpm --filter @ums/backend db:seed`).
- **Phase 7 – production:** S3/R2 storage driver + CDN (the `StorageDriver` interface is ready),
  KTX2 texture pipeline, admin manufacturing review of design specs, monitoring, backups,
  CSRF tokens if the API is ever served cross-site, password reset / email verification,
  admin user management UI, analytics.
- **Decisions needed:** manufacturing method (DTG / screen / embroidery) before any production
  export work; whether designs should be "upgraded" to newer configuration versions.

## Known limitations

- Older e2e specs (`customer-journey`, `editor-mobile`) look for the seed logo "NU Monogram", which the live catalogue no longer publishes (custom logos since 2026-11-19); they fail until reseeded or made data-agnostic.
- Products have no gallery photos yet, so cards show a garment-icon placeholder.

- The reference hoodie is stylised; decals stretch slightly near the side seams of the body.
- `THREE.Clock` deprecation warning comes from React Three Fiber internals.
