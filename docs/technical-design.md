# Technical Design Document — Northbridge University Merch Store

_Status: living document · Last updated 2026-11-24_

Related: [architecture.md](architecture.md) (data flow detail) · [status.md](status.md) (what is
built) · [3d-model-guidelines.md](3d-model-guidelines.md) · [ADR 001](adr/001-decal-rendering.md)
· [ADR 002](adr/002-configuration-snapshots.md)

---

## 1. Summary

An online store for official university apparel where customers **design their own garment in
real-time 3D** before buying. A customer picks a hoodie, T-shirt or long-sleeve, chooses colours
per panel (body, sleeves, hood, cuffs…), places approved university logos, adds their own
lettering in approved typefaces, and checks out as a guest. University staff control everything
the customer may choose (colours, logos, fonts, print areas, sizes, stock, prices) from an admin
panel, and process orders from there.

The defining constraint: **customers can only ever produce on-brand designs.** Every option shown
in the editor comes from a configuration the admin has published, and every design is validated
against that same configuration on the server before it can be saved or ordered.

## 2. Goals and non-goals

**Goals**

- Customisable garments rendered in 3D in the browser, on desktop and phones.
- Brand safety: only approved marks, fonts, colours and print regions; identical validation on
  client and server.
- Guest checkout — no account needed to buy. Accounts are optional (to save designs).
- Admin can change the catalogue and customisation rules without a code deploy.
- Historical designs and orders stay reproducible after the catalogue changes.

**Non-goals (for now)**

- Customer-uploaded artwork (customers have no upload endpoints — deliberate, for brand safety).
- Multi-university tenancy in the UI (the schema has a `University` table; the store is
  single-tenant).
- Production artwork export (blocked on the manufacturing-method decision, §12).

## 3. Users and roles

| Role                | What they do                                                                       | Access                              |
| ------------------- | ---------------------------------------------------------------------------------- | ----------------------------------- |
| Guest               | Browse, design in 3D, add to cart, check out, track an order (number + email)      | Public                              |
| Customer (optional) | Everything a guest can, plus save / reopen / autosave designs                      | Email + password                    |
| Staff / admin       | Catalogue, brand library, 3D models, customisation rules, inventory, orders, audit | `/admin/login` (username), unlinked |

## 4. System overview

```
┌──────────────────────────┐        REST/JSON         ┌───────────────────────────┐
│  apps/fd  (Next.js 16)   │ ───────────────────────▶ │  apps/bd  (Express 5)     │
│  Storefront · 3D editor  │   httpOnly JWT cookie    │  modules/<domain>         │
│  Admin panel             │ ◀─────────────────────── │  Prisma ──▶ PostgreSQL    │
└────────────┬─────────────┘                          └─────────────┬─────────────┘
             │ shared types + Zod schemas + validation               │ StorageDriver
             └──────────────▶  packages/shared  ◀───────────────────┘ (local disk → S3/R2)
```

- **Monorepo** (pnpm workspaces): `apps/fd` (web, port 3000–3005), `apps/bd` (API, port 4100),
  `packages/shared` (DTOs, Zod schemas, the design-document format and its validator).
- One source of truth for rules: `validateDesignAgainstConfig` in `packages/shared` runs in the
  browser (instant feedback) and in the API (enforcement).

## 5. Technology choices

| Layer         | Choice                                                                | Why                                                            |
| ------------- | --------------------------------------------------------------------- | -------------------------------------------------------------- |
| Web framework | Next.js 16 (App Router), React 19, TypeScript                         | Routing, code-splitting of the heavy 3D bundle                 |
| UI            | Tailwind CSS 4, shadcn/Base UI components, lucide icons               | Consistent primitives, accessible dialogs/sheets               |
| 3D            | Three.js, React Three Fiber, Drei (`Decal`, `useGLTF`, controls)      | Declarative scene graph; projected decals for prints (ADR 001) |
| State / data  | Zustand (editor + cart), TanStack Query (server data)                 | Undo/redo-friendly store; cached, deduplicated API calls       |
| Motion        | GSAP + ScrollTrigger, Lenis (landing page only, reduced-motion aware) | Scroll reveals without affecting app pages                     |
| API           | Express 5, Zod validation, Helmet, CORS allow-list, rate limiting     | Small, explicit request pipeline                               |
| Database      | PostgreSQL + Prisma 6 (migrations, typed client)                      | Relational integrity for catalogue; `jsonb` for snapshots      |
| Auth          | bcrypt (12 rounds), HS256 JWT in `httpOnly` `SameSite=Lax` cookie     | No tokens exposed to JS                                        |
| Tests         | Vitest (unit), Supertest (API), Playwright (E2E, desktop + mobile)    | See §10                                                        |

## 6. Core design concepts

### 6.1 Draft configuration → immutable published snapshot

Admins edit **draft** rows (zones, placement regions, logo/font/colour assignments, tool toggles,
limits). Nothing reaches customers until **Publish**, which validates the draft and writes a new,
versioned `ConfigurationRelease` — an immutable JSON snapshot (`ProductConfiguration`).

- The editor builds every option from the snapshot. **No product options are hard-coded in the
  frontend.**
- A saved design records the `configVersion` it was made against, so later admin changes
  (removing a colour, replacing a logo) never break it. Orders copy the snapshot too.
- `GET /products/:slug/configuration` (latest) is `no-cache` + ETag; a specific `?version=n` is
  cacheable forever.

### 6.2 The design document

A design is plain JSON (Zod schema in `packages/shared/src/design.ts`): zone → colour id, plus an
ordered list of elements (logo or text). Each element stores a **mesh-local** position, normal and
UV anchor, rotation, size in cm, opacity, and font/colour/asset ids. No Three.js objects or
screenshots are persisted. The UV anchor lets the server check that a print sits inside an allowed
region without loading any geometry.

### 6.3 Rendering prints: projected decals

Each logo/text layer is a Drei `<Decal>` projected onto the garment (ADR 001). This tolerates
imperfect UV layouts and gives per-layer stacking, opacity and hit-testing. UV-space composition
remains the planned basis for flat manufacturing artwork.

### 6.4 3D garment pipeline

Source GLBs go through `pnpm --filter @ums/backend prepare:model` (rename meshes to zone names,
bake transforms and morph targets, normalise colour, WebP textures, scale to real height), are
uploaded in the admin, validated (report of meshes/triangles/UVs), and versioned on replace.

## 7. Data model (grouped)

| Group         | Tables                                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity      | `User` (role), `University`                                                                                                                         |
| Catalogue     | `Category`, `Product`, `ProductImage`, `ProductVariant` (size, SKU, price delta, stock)                                                             |
| Brand library | `Logo`, `Font`, `Color`, `Asset` (content-addressed files)                                                                                          |
| Customisation | `ProductModel`, `CustomizationConfig`, `ProductZone`, `PlacementRegion`, `ProductLogo/Font/Color`, `ZoneColor`, `LogoColor`, `ConfigurationRelease` |
| Designs       | `Design`, `DesignVersion` (immutable revisions)                                                                                                     |
| Commerce      | `Cart`, `CartItem`, `Order`, `OrderItem`, `Payment`, `InventoryReservation`, `OrderStatusHistory`                                                   |
| Governance    | `AuditLog` (every admin mutation)                                                                                                                   |

Catalogue entities are soft-deleted (`deletedAt`, `ARCHIVED`); published snapshots and saved
designs keep working after deletion.

## 8. API surface (summary)

| Area     | Endpoints                                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth     | `POST /auth/register · /login · /logout · /admin/login`, `GET /auth/me`                                                                                                     |
| Store    | `GET /categories`, `GET /products?q&category&featured&sort&page`, `GET /products/:slug`, `GET /products/:slug/configuration[?version]`                                      |
| Designs  | `GET/POST /designs`, `GET/PUT/DELETE /designs/:id` (signed-in customers)                                                                                                    |
| Commerce | `POST /cart/quote` (server re-prices + re-validates), `POST /orders` (idempotent, oversell-proof), `GET /orders/:number?email=`                                             |
| Admin    | CRUD for categories, colours, logos, fonts, models, products/variants/images, customisation + publish, inventory, customers, orders + status workflow, audit log, dashboard |

Responses use a common `{ data }` / error envelope. Prices are integer minor units.

## 9. Frontend structure

| Route                             | Purpose                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| `/`                               | Landing: interactive hero (garment + colour → editor), categories, featured, order tracking |
| `/shop`                           | Search, category filter, sort, pagination                                                   |
| `/products/[slug]`                | Gallery / 3D preview, sizes + availability, "Customise" CTA                                 |
| `/editor/[slug]?design=&color=`   | Full-screen 3D design studio                                                                |
| `/cart`, `/checkout`              | Guest cart (localStorage) and checkout                                                      |
| `/orders/[number]`                | Confirmation + lookup by email                                                              |
| `/account`, `/login`, `/register` | Optional account, saved designs                                                             |
| `/admin/**`                       | Staff panel                                                                                 |

All storefront links are built by `apps/fd/src/lib/routes.ts`, so new pages plug in at one place.
Code is grouped by feature under `apps/fd/src/features/{products,editor,cart,auth,admin}`.

## 10. Testing strategy

| Level      | Tool       | Covers                                                                                                           |
| ---------- | ---------- | ---------------------------------------------------------------------------------------------------------------- |
| Unit       | Vitest     | Shared validation rules, editor store (undo/redo, limits), placement maths, garment-colour helpers               |
| API        | Supertest  | Auth, uploads (magic bytes, SVG sanitising), admin vertical slice, orders (idempotency, stock), model validation |
| End-to-end | Playwright | Customer journey (shop → editor → save → reopen), guest checkout fulfilled by admin, mobile editor, landing page |

Rule of thumb: a business rule gets a unit test in `packages/shared` **and** an API test proving
the server enforces it; a user-visible flow gets a Playwright test.

## 11. New UI direction (reference mockup, 2026-11-24)

The team shared a mobile-first shop mockup (four screens: home, product hero, product detail with
turntable, immersive product view). It is a **visual direction**, not a spec. Mapping it onto the
system:

| Mockup element                                   | Existing support                                    | Work needed                                                         |
| ------------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------- |
| Search bar                                       | `GET /products?q=`                                  | UI only (voice/mic input: out of scope)                             |
| Round category chips (Pant, Hoodie, Shirt…)      | `GET /categories`                                   | Add an icon/image to `Category` (schema + admin upload)             |
| Bento product tiles with photos, "+" quick add   | Product list + `ProductImage`                       | Needs real product photography; quick-add needs a size picker sheet |
| Product hero banner (name, price, Buy Now)       | `GET /products/:slug`                               | UI only                                                             |
| Colours / Sizes / Styles tiles                   | Colours = published snapshot; sizes = variants      | "Styles" has no model yet → treat as garment type, or defer         |
| "You may like more" carousel                     | `GET /products?category=`                           | UI only (same-category query)                                       |
| 3D turntable with rotate arrows, thumbnail strip | `ProductPreview3D`, colour switching (landing hero) | Reuse; thumbnails = colour options                                  |
| Closet / About / Reviews tabs                    | Description only                                    | Reviews need a new model + moderation → defer                       |
| Size row S–XXL + size chart                      | `ProductVariant.size` + availability                | Size-chart content per category (new field or static page)          |
| Add to Cart / Buy Now                            | Cart store, checkout                                | Buy Now = add line + go to `/checkout`                              |
| Bottom tab bar (home, bag, wishlist, profile)    | Home, cart, account exist                           | Wishlist is new (recommend localStorage, matching guest checkout)   |
| Swipe between products (dot pager, arrows)       | —                                                   | UI only                                                             |

**Brand note:** the mockup shows third-party brand logos (adidas, Nike, Gucci). These must not
appear in the store. Use university marks from the brand library only.

**Proposed delivery order**

1. Design tokens + mobile shell (bottom tab bar on phones, search, category chips with icons).
2. Product detail redesign (turntable, colour thumbnails, size row, sticky Add to Cart / Buy Now).
3. Home bento grid + "You may like more" (needs product photos from the admin).
4. Wishlist (local), size chart.
5. Reviews: only after a moderation decision.

Each step ships with Playwright coverage on both desktop and mobile projects.

## 12. Security

bcrypt passwords; `httpOnly` cookie JWT; role check on every `/api/admin` route; Helmet; CORS
allow-list; stricter rate limits on auth; uploads checked by magic bytes, SVGs sanitised, assets
served with a sandboxing CSP and `nosniff`; no customer uploads; the server re-prices every cart
and re-validates every design (never trusts client totals); all admin mutations audited.

## 13. Status, risks and open decisions

**Built:** catalogue, brand library, customisation + publishing, 3D editor, saved designs, guest
checkout, admin orders, redesigned landing page (see [status.md](status.md)).

**Next:** online payments + webhooks, order emails, shipping/tax rules; then production storage
(S3/R2 + CDN), KTX2 textures, monitoring, backups.

| Risk / decision                                            | Impact                                                       |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| Manufacturing method (DTG / screen / embroidery) undecided | Determines print areas, colour limits, and the export format |
| Temporary admin credentials                                | Must be replaced before launch                               |
| Third-party garment GLBs                                   | Licensing must be confirmed before production use            |
| 3D performance on mid-range phones                         | Only headless (SwiftShader) runs profiled so far             |
| Designs stay on their config version                       | "Upgrade to latest configuration" flow not yet designed      |
| No product photography                                     | Blocks the photo-led layouts in the new UI direction         |
