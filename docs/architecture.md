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

Security: bcrypt (12 rounds) passwords, HS256 JWT in an `httpOnly`, `SameSite=Lax` cookie
(`Secure` in production), role checks on every `/api/admin` route, Helmet, CORS allow-list,
rate limiting (stricter on auth), upload validation by magic bytes + SVG sanitisation, assets
served with a sandboxing CSP and `nosniff`. Customers have no upload endpoints.
