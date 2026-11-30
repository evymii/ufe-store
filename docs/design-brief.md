# Design brief — Northbridge Store

_For: UI/UX designer. Last updated: 2026-11-30._

This document describes what the product is, who uses it, and every screen with the content,
actions and states it needs. Everything marked **Live** already works in code and can be
redesigned; everything marked **New** does not exist yet and needs a design from scratch.

---

## 1. Project overview

**Northbridge Store** is the official merchandise store of a university. Its core feature is a
**live 3D customiser**: customers pick a garment (hoodie, t-shirt, long-sleeve), recolour its
parts, place official university logos and add their own lettering, see the result in 3D, and
order it — **without creating an account**.

There are two products in one:

| Part           | Who                                     | Purpose                                                                                |
| -------------- | --------------------------------------- | -------------------------------------------------------------------------------------- |
| **Storefront** | Students, alumni, parents, staff, fans  | Browse, customise in 3D, buy, track orders                                             |
| **Admin**      | Store staff (a few people, desktop use) | Manage catalogue, upload logos/fonts/3D models, configure customisation, fulfil orders |

### Goals

1. A customer goes from landing page to a customised garment in the cart in **under 2 minutes**.
2. The customiser feels **playful but trustworthy**: the 3D preview must match what is printed.
3. Buying needs **no account**. Accounts are optional, for saving designs.
4. Staff can run the store **without a developer**: every product option comes from admin.

### Design principles

- **The garment is the hero.** The 3D model gets the most space on every screen it appears on;
  UI around it should be quiet (current canvas background: warm off-white `#f3f2ef`).
- **Official, not generic.** It must feel like the university's own store, not a print-on-demand
  template. Logos are licensed marks: never shown distorted, recoloured outside the allowed
  colours, or cropped.
- **Nothing is hard-coded.** Garments, colours, logos, fonts and categories are all created in
  admin, so layouts must handle any number of them (1 colour or 30, short or long names).
- **Mobile is first-class.** Many customers will customise on a phone, including the 3D editor.
- **Accessible.** WCAG 2.2 AA contrast, visible focus, full keyboard use, reduced-motion
  alternatives for all animation.

### Current visual baseline

Clean, neutral, Apple-store-like: Geist Sans, black/white/neutral greys, rounded components
(shadcn/ui), GSAP scroll motion on the home page. You are free to propose a stronger
**brand identity** (colour, type, logo lock-up, illustration, photography style). Please deliver
it as tokens (colour, type scale, spacing, radius, shadow) so it maps directly to code.

---

## 2. Users and key journeys

| Persona                | Need                                            | Journey                                                                               |
| ---------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Guest buyer**        | Quick custom hoodie for themselves or as a gift | Home → pick garment & colour in hero → Editor → Add to cart → Checkout → Confirmation |
| **Browser**            | Wants a plain (non-custom) item                 | Home → Shop → Product → choose size → Add to cart → Checkout                          |
| **Returning designer** | Iterates on a design over several days          | Sign in → Account → Saved designs → Editor → Save / Add to cart                       |
| **Order checker**      | "Where is my order?"                            | Home "Track order" (number + email) → Order status page                               |
| **Store staff**        | Fulfil orders, keep catalogue current           | Admin login → Dashboard → Orders → Order detail → update status                       |
| **Catalogue admin**    | Launch a new garment                            | Upload 3D model → Create product → Sizes & stock → Customisation → Publish            |

---

## 3. Global elements (storefront)

### Header — Live

- Store logo/wordmark (links home).
- Main nav, generated from categories: "Shop all" + one link per published category.
- Right side: Account (or Sign in), Admin link (staff only), Cart icon with item count badge.
- Mobile: hamburger → slide-down menu with the same links.
- States: signed out / signed in (shows sign-out) / staff.

### Footer — Live

Link columns (shop, help, about) and legal line. Needs proper design.

### Shared patterns to design once and reuse

- **Toasts** (success / error), e.g. "Design added to your cart".
- **Empty states** (cart empty, no products found, no saved designs, no orders).
- **Loading** skeletons for product grids, product detail, 3D canvas loading.
- **Error** states: page not found, product unavailable, network/server error.
- **Form validation**: inline field errors + a summary at the top for long forms.
- **Price display**: currency formatted, e.g. `$45.00`; price differences per size ("+$3.00").
- **Status badges** (order status, product status).
- **3D canvas** container: loading, WebGL not supported, "context lost — reloading" fallback.

---

## 4. Storefront screens

### 4.1 Home — `/` — Live

| Section                     | Content                                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hero**                    | Headline "Make it yours." Interactive 3D garment. Customer picks a garment type and a colour; the 3D model recolours live. CTA opens the Editor with that garment + colour.   |
| **Shop by category**        | Category tiles (image/illustration, name). Any number of categories.                                                                                                          |
| **How customisation works** | 4 steps: Choose your colours → Place official marks → Add your lettering → Check out as a guest. Plus 3 value props: Live 3D preview, Officially licensed, No account needed. |
| **Featured**                | Grid of featured product cards. Empty state: "No featured products yet."                                                                                                      |
| **Track your order**        | Dark band, "No account. No fuss." Order number field (e.g. `NB-7KQ2M9XA`) + email → order status page.                                                                        |

Motion: scroll-driven reveals; everything must also work with reduced motion (static).

### 4.2 Shop — `/shop` — Live

- Search field, category filter (chips or sidebar), sort: Newest / Price low→high /
  Price high→low / Name.
- Product grid (cards: image or garment placeholder, name, price, "Customisable" indicator).
- Pagination.
- States: loading, no results ("No products found" + clear filters), category with no products.
- Note: products have **no photos yet**, so cards currently show a garment icon. Please design
  both the photo version and a good-looking no-photo fallback.

### 4.3 Product detail — `/products/[slug]` — Live

- Gallery (photos) and/or interactive 3D preview, switchable.
- Name, price, description, "Details" section.
- **Size selector** with availability (in stock / low / sold out per size; price may differ per size).
- Quantity stepper (1–20).
- Primary CTA **Customise** (opens Editor) — only if the product is customisable.
- Secondary CTA **Add to cart** (plain, uncustomised).
- States: sold out ("Currently sold out."), size not chosen, cart full (max 20 lines).

### 4.4 3D Editor — `/editor/[product]` — Live (most important screen)

The customer designs their garment here. Layout today:

- **Desktop:** top bar · left tool rail (icons) + tool panel (~350 px) · large 3D canvas ·
  floating inspector for the selected layer.
- **Mobile:** top bar · 3D canvas (top half) · tool panel below / bottom sheet.

**Top bar:** back to product, editable design name, Undo / Redo, save state
("Saving…" / "Saved"), **Save** (or "Sign in to save" for guests), **Add to cart**.

**Canvas:** 3D garment the customer can rotate and zoom. Camera view switcher: Front / Back /
Left / Right. Hint chip (e.g. "Drag to rotate"). When placing a logo or text, **allowed print
areas are highlighted** and a ghost preview follows the pointer; placing outside is refused
(needs a clear "can't place here" feedback).

**Tool panels (left rail):**

| Tool        | Content                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Colours** | One row per garment part (Body, Sleeves, Hood, Cuffs, Pocket…) with colour swatches allowed for that part.                                                   |
| **Logos**   | Grid of official logos. Click/tap then click on the garment to place.                                                                                        |
| **Text**    | Add text → choose approved font, colour, size, letter spacing, line height, alignment, multi-line.                                                           |
| **Layers**  | List of placed logos/text in stacking order: select, move up/down, duplicate, delete, lock, hide. Empty: "No layers yet. Add a logo or text to get started." |

**Inspector (selected layer):** font/colour (text), logo tint colour (tintable logos only),
width/size (cm), rotation (+ reset), opacity, duplicate, delete, close. Hint: "Drag the layer on
the garment to move it."

**Add to cart dialog:** size selector with availability, quantity, price, confirm.

**Other states:** loading the model, recovery banner ("We found unsaved changes — restore?"),
limit reached (max logos/text per area), WebGL unavailable, product no longer available.

**Keyboard shortcuts** exist (⌘S save, ⌘Z / ⇧⌘Z undo/redo, ⌘D duplicate, Delete, Esc to
deselect) — a small "shortcuts" help overlay would be welcome.

### 4.5 Cart — `/cart` — Live

- Line items: thumbnail, name, size, "Custom design · <design name>" tag, quantity stepper,
  line price, remove. **New:** a rendered design preview as the thumbnail for customised lines,
  and an "Edit design" link back to the editor.
- Summary: Subtotal, Shipping (flat fee), Tax, Total, **Checkout** CTA.
- Server re-checks every line: items can become invalid (sold out, price changed, logo
  withdrawn) → highlight the line + "Fix the highlighted items to continue."
- Empty state: "Your cart is empty" + CTA to shop.
- Limits: max 20 lines, max 20 per line.

### 4.6 Checkout — `/checkout` — Live

- **Contact:** name, email, phone (optional).
- **Shipping address:** street, apartment (optional), city, state/region (optional),
  postal code, country.
- **Order note** (optional).
- **Your order:** compact summary + totals, **Place order** CTA.
- No account needed; signed-in users get name/email prefilled.
- States: field errors, submitting, stock ran out during checkout, network error (safe to retry,
  will not double-order).
- **New — Payment step:** online payment is the next feature. Please design the payment section
  (card form / redirect to provider, processing, failed, retry) as part of checkout.

### 4.7 Order confirmation & tracking — `/orders/[number]` — Live

- Order number (prominent, copyable), status, items with design previews, totals,
  contact, shipping address.
- **Status timeline:** Awaiting payment → Paid → In review → In production → Shipped →
  Delivered (also Cancelled / Refunded).
- "Find your order" form (order number + email) for lookup.
- States: just placed (thank-you tone), not found / wrong email.

### 4.8 Sign in / Register — `/login`, `/register` — Live

- Email + password (register adds name). Link between the two.
- Must explain accounts are **optional** ("only needed to save designs").
- States: wrong credentials, email taken, too many attempts (rate-limited).
- **New:** Forgot password / reset password screens, email verification screen.

### 4.9 Account — `/account` — Live

- **Saved designs:** cards with preview, name, product, last edited; open in editor, delete.
- **Orders:** list with number, date, total, status.
- Empty states for both. Sign out.

### 4.10 New pages to design

- Static: About, Contact / Help (FAQ, sizing guide, shipping & returns), Privacy, Terms.
- 404 and generic error page.
- Transactional **emails**: order received, payment confirmed, shipped (with tracking),
  password reset.

---

## 5. Admin screens (desktop only, staff)

Shared shell: left sidebar navigation, page header with **title + one-line description**,
primary action top-right, data tables with search/filter, side sheets or dialogs for edit forms.
Status badges everywhere: **Draft / Published / Archived**. Priority is clarity and density,
not decoration.

| Screen                | Route                            | Content and actions                                                                                                                                                                                                                                                           |
| --------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Admin sign in**     | `/admin/login`                   | Username + password, "Store staff only." Not linked from the storefront.                                                                                                                                                                                                      |
| **Dashboard**         | `/admin`                         | Order tiles by status (awaiting payment, in production…), catalogue and customisation health, recent activity.                                                                                                                                                                |
| **Orders**            | `/admin/orders`                  | Table: order, placed, customer, items, total, status, "customised" icon. Search (number, email, name), filter by status.                                                                                                                                                      |
| **Order detail**      | `/admin/orders/[id]`             | Items with **design spec for production** (colours per part, each logo/text with size, position, font), totals, customer, ship-to, customer note, payments ("Mark paid"), status history, **Update status** with note (only valid next statuses offered), closed-order state. |
| **Products**          | `/admin/products`                | Table: product, category, price, variants, status, customisation state. Search, status filter, **New product** dialog (name, slug, category, base price, currency, description).                                                                                              |
| **Product edit**      | `/admin/products/[id]`           | Details form; **Sizes & stock** table (size, SKU, stock, ± price, active, add row); gallery images (upload/remove/reorder); link "3D customisation → Configure".                                                                                                              |
| **Customisation**     | `/admin/products/[id]/customize` | The most complex admin screen (see below).                                                                                                                                                                                                                                    |
| **Inventory**         | `/admin/inventory`               | Stock per product and size, out-of-stock highlighting.                                                                                                                                                                                                                        |
| **Categories**        | `/admin/categories`              | Table + form: name, slug, description, sort order, status.                                                                                                                                                                                                                    |
| **Colours**           | `/admin/colors`                  | Master palette: swatch, name, HEX (with picker), status.                                                                                                                                                                                                                      |
| **Logos**             | `/admin/logos`                   | Grid of marks; upload SVG/PNG, replace artwork, name, description, status, "tintable" with permitted tint colours.                                                                                                                                                            |
| **Fonts**             | `/admin/fonts`                   | Upload font file, family, display name, weight, style, licence note, status, live preview of the typeface.                                                                                                                                                                    |
| **3D models**         | `/admin/models`                  | Upload GLB, **validation report** (errors/warnings, triangles, size in metres, materials, textures), 3D preview, upload new version, version history.                                                                                                                         |
| **Customers**         | `/admin/customers`               | Table: name, email, designs, orders, joined. Search.                                                                                                                                                                                                                          |
| **Audit log**         | `/admin/audit`                   | Every admin change: when, who, action, entity, details.                                                                                                                                                                                                                       |
| **New — Staff users** | —                                | Manage staff accounts and roles.                                                                                                                                                                                                                                              |

### Customisation configurator (admin)

A draft/publish editor. Customers keep seeing the last **published** version until staff press
**Publish**. Sections:

1. **Model, tools & limits** — choose the 3D model; toggle editor tools (colours/logos/text);
   min/default/max ranges for sizes.
2. **Library assignments** — which logos, fonts and text/tint colours this product offers.
3. **Colour zones** — garment parts customers can recolour: label, key, which meshes, available
   colours, default colour.
4. **Placement regions** — where logos/text may go, drawn as rectangles on the model's UV map
   with a **live preview on the 3D model on hover**; max elements per region; "Entire mesh"
   shortcut.
5. **Publish** — runs checks first ("Checking…"), shows warnings, then publishes a new version.
   **Release history** lists past versions.

The 3D preview and the forms should sit side by side so staff see what they change.

---

## 6. Cross-cutting requirements

- **Breakpoints:** mobile 360–767 px, tablet 768–1023 px, desktop ≥ 1024 px. Admin may be
  desktop-only (≥ 1280 px) but must not break on a laptop.
- **Touch:** 44×44 px minimum targets; the editor must work one-handed on a phone (rotate with
  one finger, controls reachable by thumb).
- **Content stress cases:** long product/category names, 1 vs. 30 colour swatches, 0 vs. 40
  logos, long German-style words in addresses, prices with large numbers.
- **Accessibility:** colour swatches need names (not colour alone), 3D actions need non-3D
  alternatives where possible (layer list, numeric inputs), visible focus states.
- **Motion:** purposeful, short (150–300 ms UI, longer only for hero storytelling); every
  animation has a reduced-motion version.

---

## 7. Deliverables and priority

| Priority | Deliverable                                                                                                                  |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| P0       | Brand identity + design tokens (colour, type, spacing, radius, shadow, icon style)                                           |
| P0       | 3D Editor — desktop and mobile, all panels and states                                                                        |
| P0       | Home, Product detail, Cart, Checkout **including the new payment step**, Order confirmation                                  |
| P1       | Shop, Account, Sign in/Register (+ password reset), Order tracking                                                           |
| P1       | Component library (buttons, inputs, swatches, steppers, badges, toasts, dialogs, sheets, tables, empty/loading/error states) |
| P2       | Admin: Orders, Order detail, Customisation configurator, Products                                                            |
| P2       | Remaining admin screens, static pages, transactional emails                                                                  |

Please deliver in **Figma** with components and variables matching the tokens, both light
(required) and dark (optional) modes, and annotated interaction states (default, hover, focus,
active, disabled, error, loading).

## 8. Open questions for the team

- Final university name, logo lock-up and brand colours (currently "Northbridge Store" placeholder).
- Payment provider (affects the checkout payment UI).
- Manufacturing method (print vs. embroidery) — may limit colours and print areas shown in the editor.
- Product photography: will real photos exist at launch, or 3D renders only?
