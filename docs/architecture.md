# Architecture

## Data flow: admin configuration → customer editor

```
Admin UI ──REST──▶ /api/admin/*  ──▶ draft rows (Product, ProductZone, PlacementRegion,
                                      CustomizationConfig, ProductLogo/Font/Color, …)
                                         │  POST /api/admin/customization/:id/publish
                                         ▼
                              ConfigurationRelease (immutable JSON snapshot, versioned)
                                         │  GET /api/products/:idOrSlug/configuration[?version=n]
                                         ▼
Editor (Next.js client) builds every option from the snapshot → DesignDocument (JSON)
                                         │  POST/PUT /api/designs  (validated against that snapshot)
                                         ▼
                              Design + DesignVersion (immutable revisions)
```

- **Nothing product-specific is hard-coded in the frontend.** Zones, colours, logos, fonts,
  placement regions, tools and limits all come from the published snapshot.
- **Draft vs. published.** Admin edits never affect customers until _Publish_. Publishing
  validates the draft (`configuration.builder.ts`), refuses no-op publishes, and writes a new
  `ConfigurationRelease` version inside a transaction guarded by an advisory lock.
- **Cache invalidation.** `GET …/configuration` (latest) is `Cache-Control: no-cache` with an
  `ETag` of `cfg-<product>-v<version>`, so a publish is visible on the next request. A specific
  `?version=` is immutable and cacheable forever.
- **Asset versioning.** Uploaded files are content-addressed (`<kind>s/<sha256>.<ext>`) and
  never overwritten; "replace" creates a new `Asset` and repoints the logo/font/model. Snapshots
  store storage _keys_; URLs are resolved at read time (`resolveAssetUrls`) so a CDN move does
  not break historical snapshots.
- **Soft deletion.** Logos, fonts, colours, models, products, categories are soft-deleted
  (`deletedAt`, status `ARCHIVED`) and removed from _draft_ assignments only. Published snapshots
  and saved designs keep working.

## Design document

Defined once in `packages/shared/src/design.ts` (Zod) and validated on both sides by
`validateDesignAgainstConfig`. Elements store mesh-local `position`, `normal`, the anchor `uv`
(lets the server verify the placement region without geometry), rotation, size in cm, asset IDs
and typography. Array order = stacking order. No Three.js objects or screenshots are persisted.

## Editor (apps/fd/src/features/editor)

| Piece                          | Responsibility                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `state/editor-store.ts`        | Zustand store: document, history (coalesced), selection, interaction state machine (`idle ⇄ placing`, `idle ⇄ dragging`) |
| `useDragStore/useHoverStore`   | Pointer-rate transient data, kept out of history                                                                         |
| `components/garment.tsx`       | Renders GLB meshes with per-zone fabric materials; raycast handling                                                      |
| `components/decal-element.tsx` | One layer = Drei `<Decal>` (DecalGeometry) with logo/text texture                                                        |
| `lib/placement.ts`             | Hit → mesh-local data, back-face rejection, projector orientation                                                        |
| `lib/textures.ts`              | Ref-counted texture cache; logo rasterisation; FontFace loading + canvas text                                            |
| `state/use-design-persistence` | Local recovery draft, server save, autosave (existing designs)                                                           |

## Backend (apps/bd/src)

`modules/<domain>/{*.routes,*.controller,*.service}.ts` — routes wire middleware, controllers
parse/validate input with shared Zod schemas, services own business rules and Prisma access.
Cross-cutting: `middleware/` (auth, error envelope, rate limiting, uploads), `storage/`
(driver interface: Cloudinary when `CLOUDINARY_URL` is set, images as image assets and GLB/fonts as raw files under the `ufestore/` folder; local disk otherwise and in tests), `modules/audit` (every admin mutation is logged).

Database: Postgres on Neon (Lakebase Postgres), project `ufe-store` in `aws-ap-southeast-1`.
The API connects through Neon's pooler (`DATABASE_URL`); Prisma migrations use the direct
connection (`DIRECT_URL`, `directUrl` in `schema.prisma`). Tests always run against the local
`ums_test` database: the test setup pins both URLs, so nothing reads the Neon URLs from `.env`.

Security: bcrypt (12 rounds) passwords, HS256 JWT in an `httpOnly`, `SameSite=Lax` cookie
(`Secure` in production), role checks on every `/api/admin` route, Helmet, CORS allow-list,
rate limiting (stricter on auth), upload validation by magic bytes + SVG sanitisation, assets
served with a sandboxing CSP and `nosniff`. Customers have no upload endpoints.

## Site content (Admin › Content → Home)

Home section text and photography are data, not code. `packages/shared/src/site-content.ts`
holds one Zod schema per section (`homeSectionSchemas`: hero, story, yourTurn, closeUp,
collections, featured, mission, ending, track) and `HOME_CONTENT_DEFAULTS`, the launch copy with
the stock photos (`STOCK_SITE_IMAGES`: the launch photography stored once in the store's
Cloudinary account, with URL, storage key and pixel size; nothing is served from `apps/fd/public`). Layout-bound
counts are part of the schema: seven story steps (the 3D choreography), four close-up shots.

- Storage: `SiteSection` (one row per section key, validated JSON). No row → the default; a
  stored section that no longer validates also falls back to the default (logged).
- Images are references, never URLs: `{ assetId }` for an upload (stored through the asset
  pipeline, kind `IMAGE`) or `{ stock }` for a stock photo. `storage:gc` treats stock storage
  keys as in use, so a database without Asset rows for them never orphans them. `modules/content` resolves
  them to `SiteImageDto` (URL + size) at read time, so a storage move needs no data change.
- API: `GET /api/content/home` (public, every section resolved); admin `GET /content/home`,
  `PUT /content/home/:section` (idempotent replace, re-validated, unknown assets → 422),
  `DELETE /content/home/:section` (reset), `POST /content/images` (upload). All audited.
- Web: Home's route loads the content on the server (`getHomeContent`, defaults if the API is
  down) and passes each section its slice, so the first paint already shows published content.
  `lib/site-image.ts` gives `next/image` the right source: Cloudinary images (stock and uploads)
  resized by Cloudinary per screen width, other uploads (local disk in development) as stored. Interface wording (aria
  labels, button states) stays in `src/i18n/mn.ts`.
- Admin: `/admin/content` lists sections (Edited / Default); `/admin/content/[section]` renders
  the form from `features/admin/content/section-fields.ts` (labels, order, image size hints) and
  validates with the same shared schema before saving.
