# Implementation status

_Last updated: 2026-12-01 — UFE restyle (Figma "ufe-store"): foundations, components, Home._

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
| Guest checkout       | Browser cart (localStorage), plain or customised lines; server re-prices and re-validates designs (`POST /api/cart/quote`); checkout with contact + shipping details, no account (`POST /api/orders`, idempotent, oversell-proof stock decrement); confirmation + lookup by number + email                                                            | Supertest + Playwright                         |
| Admin orders         | Staff sign-in at `/admin/login` by username (not linked from the store); order list (status filter, search), detail with design spec for production, status workflow with history/notes, manual "mark paid" payment record, restock on cancel/refund before production; dashboard order tiles                                                         | Supertest + Playwright                         |
| Landing page         | Interactive hero (pick garment + colour from the published config, live 3D recolour, hands both to the editor via `/editor/<slug>?color=<id>`), category tiles, how-it-works, featured, guest order tracking; API-driven header nav with mobile menu; footer link columns; all storefront URLs built via `src/lib/routes.ts`                          | Vitest + Playwright (`e2e/landing*.spec.ts`)   |
| Validation           | Design rules enforced identically client-side and server-side (regions/UV bounds, capacity, sizes, permitted colours/fonts/logos, text limits)                                                                                                                                                                                                        | Vitest + Supertest                             |

| UFE restyle (Home) | Figma "ufe-store" page: UFE tokens + type styles, Mongolian UI (`src/i18n/mn.ts`), UFE STORE wordmark, MNT prices (`160,000₮`), header + phone tab bar + footer, product card, and Home top to bottom: video hero, pinned 7-step scroll story on the real GLB, "Your turn" picker, expanding close-up, pinned collection card stack, shared-designs 3D ring (flagged), featured, campus voices, packaged ending, order check by number + phone; GSAP ScrollTrigger + Lenis with reduced-motion final states | Vitest + Supertest + Playwright (`e2e/landing*.spec.ts`, `components.spec.ts`) |

## UI built ahead of its API (feature flags, `src/lib/flags.ts`)

On in development, off in production until the backend exists. What the backend needs:

| Flag             | UI                                                   | Endpoints needed                                                                                                                                         |
| ---------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wishlist`       | Heart on cards and header (saved in this browser)    | `GET/POST /api/wishlist`, `DELETE /api/wishlist/:productSlug` (account), merge of the local list on sign-in                                              |
| `sharedDesigns`  | Home ring/gallery/list of student designs, share CTA | `POST /api/designs/:id/share` (publish, moderation status), `GET /api/shared-designs?sort=saves` (thumbnail, saves), `POST /api/shared-designs/:id/save` |
| `designExport`   | Story step 5 "Файлаар татаж авах" (button disabled)  | `GET /api/designs/:id/export?format=png\|pdf\|svg` (server-side render; logo-usage terms acknowledgement)                                                |
| `customRequests` | Story step 7 "Бидэнтэй холбогдох" (links to address) | `POST /api/custom-requests` (name, phone/email, group, quantity, description; admin inbox + audit)                                                       |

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

- Home media (hero video, close-up photo, packaged-product photo, student videos/quotes) is not supplied yet: sections show the brand gradient or a neutral tile (`src/features/home/content.ts`). Sample student quotes show in development only.
- Product, collection and shared-design tiles show a neutral garment icon until product photos exist; per-card 3D thumbnails of the real GLB are a follow-up (one shared renderer).
- The scroll story recolours the real garment per step; the logo and lettering decals of steps 2 and 4 are not drawn on it yet.
- Footer "Хэмжээний заавар / Хүргэлт ба буцаалт / Түгээмэл асуулт / Нууцлал / Нөхцөл" pages do not exist yet and render as text; Facebook/Instagram URLs are not configured.
- Products created before 2026-12-01 are priced in USD; re-price them in MNT in the admin.

- Older e2e specs (`customer-journey`, `editor-mobile`) look for the seed logo "NU Monogram", which the live catalogue no longer publishes (custom logos since 2026-11-19); they fail until reseeded or made data-agnostic.
- Products have no gallery photos yet, so cards show a garment-icon placeholder.

- The reference hoodie is stylised; decals stretch slightly near the side seams of the body.
- `THREE.Clock` deprecation warning comes from React Three Fiber internals.
