# UFE Store · Home page motion spec

_For the coding agent. Put this file at `docs/motion-spec.md`. Last updated 2026-12-02._

This file describes **behaviour**, not looks. Figma shows what each section looks
like at rest; this file says what moves, when, and what triggers it. Where the two
disagree about layout, Figma wins. Where Figma is silent about motion, this file wins.

Figma file: https://www.figma.com/design/gDjGDQx0DqeVR50Q10U7vU/?node-id=311-14530

| Figma frame                      | node-id | Use it for                                      |
| -------------------------------- | ------- | ----------------------------------------------- |
| Home · Desktop 1440              | 319-43  | Resting layout of every section                 |
| Home · Mobile 390                | 321-266 | Resting layout on phones                        |
| Scroll story storyboard, desktop | 333-629 | The 7 states of section 2                       |
| Scroll story storyboard, mobile  | 335-731 | Same on phones                                  |
| Motion storyboards               | 343-881 | Card stack states, expanding media, page change |

---

## 0. Vocabulary and global rules

**Words used below**

- **Pin**: the section sticks to the viewport while the user keeps scrolling.
  The scroll distance is "used up" driving an animation instead of moving the page.
- **Pin length**: how much scroll the pin consumes, in viewport heights (`+=300%` = 3 screens).
- **p**: progress through a pin or a trigger range, from 0 (start) to 1 (end).
- **Scrub**: the animation position is tied to scroll position. Scroll back and it reverses.
- **Enter reveal**: a one-time animation that plays when a section first comes into view.
  Not scrubbed. Does not replay.

**Stack**: GSAP + ScrollTrigger + Lenis (already used on the landing page), `@gsap/react`
`useGSAP` for setup and cleanup, React Three Fiber for the garment.

**Global setup (do this once, in the Home page client wrapper)**

1. Lenis drives scrolling; call `ScrollTrigger.update` on every Lenis scroll event and
   drive Lenis from `gsap.ticker`. One Lenis instance for the page.
2. Wrap every animation in `gsap.matchMedia()` with three conditions:
   - `desktop`: `(min-width: 1024px) and (prefers-reduced-motion: no-preference)`
   - `mobile`: `(max-width: 1023px) and (prefers-reduced-motion: no-preference)`
   - `reduced`: `(prefers-reduced-motion: reduce)`
3. Call `ScrollTrigger.refresh()` after fonts load and after the 3D model reports ready.
4. Every pinned section gets `data-section="<name>"` and exposes its state as a data
   attribute (for example `data-step="3"`), so Playwright can assert it.
5. Animate only `transform`, `opacity` and `clip-path`. Never animate width, height,
   top or left.

**Default enter reveal** (referred to below as "fade-up"): `opacity 0 → 1`,
`translateY 24px → 0`, 600 ms, `power2.out`, stagger 80 ms between siblings,
trigger when the element's top reaches 80% of the viewport height, play once.

**Reduced motion (applies to every section)**: no pins, no scrub, no parallax, no
auto-playing video. Show each section in its final resting state. Section-specific
fallbacks are listed under each section.

**Header**: sticky at the top, solid white, 1 px bottom border. No hide-on-scroll.
**Mobile tab bar**: fixed to the bottom on phones at all times.

---

## 1. Video hero (`data-section="hero"`)

**Purpose**: first impression. Real students wearing the product.

**At rest**: full-width video, dark overlay, centred eyebrow, headline
"Өөрийнхөөрөө бүтээ.", one line of text, two buttons, a "Доош гүйлгэ" scroll cue,
a pause button top right.

**On page load** (not scroll): eyebrow, headline, text, buttons fade-up in that order.

**While scrolling away** (scrub, from section top at viewport top until section
bottom at viewport top):

- Video moves down slower than the page: `translateY 0 → 15%`.
- Overlay darkens: opacity `+0 → +0.35`.
- Scroll cue fades out within the first 80 px of scroll.

**Interactions**

- Pause button toggles play/pause and swaps its icon. State persists while on the page.
- "Загвараа эхлэх" → page change to the Editor (section 11).
- "Бэлэн бараа үзэх" → `/shop`.

**Video**: muted, loop, `playsInline`, poster image. Use a tall crop on phones.

**Reduced motion**: show the poster image only, no autoplay; pause button becomes play.

---

## 2. Scroll story (`data-section="story"`, `data-step="1..7"`)

**Purpose**: explain why UFE Store exists while the hoodie goes from blank to finished.
This is the most important animated section.

**Layout at rest**: left column of text, right "stage" holding the real 3D hoodie.
The stage and the hoodie never leave the screen during this section. Only the text
and the hoodie's appearance change.

### 2.1 The seven steps

The garment choreography was revised with the product owner on 2026-12-04 and replaces the
storyboard's garment column (and its order of steps 2 and 3). Source of truth:
`apps/fd/src/features/home/story-choreography.ts` (unit-tested).

| Step | Title (left)                      | Extra element under the text      | What the hoodie does                                                                                       | Stage tag           |
| ---- | --------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------- |
| 1    | Цорын ганц албан ёсны дэлгүүр     | Pill "Албан ёсны лицензтэй"       | Blank (each zone in its lightest colour), front view                                                       | "Хоосон загвар"     |
| 2    | Өнгөө өөрөө сонго                 | Colour swatches (live)            | Shell blends to the product's default colour (UFE Blue) or the picked swatch                               | zone pills          |
| 3    | Зөвхөн жинхэнэ лого               | ✓ approved / ✗ copied logo rows   | First logo fades in on the wearer's left chest                                                             | "Цээжин дээрх лого" |
| 4    | Өөрийн мэдээллээ загварт нэмээрэй | None (fonts not shown yet)        | Turns −90° to show the left sleeve, then a small logo fades in on the upper arm                            | "Ханцуйн лого"      |
| 5    | Бид хийж өгье. Эсвэл файлаа ав.   | Two option cards                  | Turns on to the back, then a large print (second logo) fades in                                            | "Ар талын зураг"    |
| 6    | Загвараа бусадтай хуваалц         | Button "Загвараа хуваалцах"       | Keeps turning the same way, a full turn back to the front                                                  | "Эцсийн загвар"     |
| 7    | Хүссэн бараа чинь алга уу?        | Contact / start-designing buttons | Shrinks, is pressed flat and sealed in a clear bag (frosted header, zip line), floating with a slight lean | "Савлагдсан"        |

Within a step the garment moves first (first ~60% of the step) and the new detail appears
after it settles. Print positions are found by raycasting relative to the model's `Body`
mesh and must land on a panel with a placement region, so any garment works.

Body copy for each step is in the Figma storyboard. Copy it exactly.

### 2.2 Desktop behaviour (pinned and scrubbed)

- Pin the whole section. Pin length `+=540%` (about 90% of a screen per transition,
  6 transitions). `scrub: 0.6`.
- Step `n` is active while `p` is in `[(n-1)/7, n/7)`. Set `data-step` when it changes.

**Text column**, at every step change:

- Outgoing block: `opacity 1 → 0`, `translateY 0 → -24px`, during the last 12% of its range.
- Incoming block: `opacity 0 → 1`, `translateY 24px → 0`, during the first 12% of its range.
- Only one block is in the DOM flow; stack all seven absolutely in the same box so
  the column height never jumps.
- The counter "0N / 07" swaps with its block.
- Extra elements (pill, rows, swatches, chips, option cards, buttons) belong to their
  block and fade with it. Option cards in step 5 additionally stagger in 80 ms apart.

**Progress bar** (7 short segments under the text): segment `k` fills left to right
while step `k` is active and stays full afterwards. Scrolling back empties it.

**Hoodie**: one R3F canvas (`story-stage.tsx`) mounted while the section is near the
viewport. ScrollTrigger writes the continuous position (0…7 steps) to a ref; `useFrame`
eases towards it (`damp`, λ 7) and applies `stagePose(x)`: rotation, print fade-ins and the
pack transition. Scrolling never re-renders React; colour changes come in as props and
blend over a few frames. Pin length is 80% of the viewport per transition. The user
cannot drag the model in this section.

**Stage tags**: each tag fades in (200 ms worth of scroll) when its step becomes
active and fades out when it ends.

**Leaving**: when `p` reaches 1 the section unpins and scrolls away normally.

### 2.3 Mobile behaviour (sticky stage, stepped not scrubbed)

Do **not** pin and scrub on phones.

- Progress bar and stage are `position: sticky` under the header. Stage height about
  45% of the viewport.
- The seven text blocks are normal-flow panels below, each `min-height: 70vh`.
- The active step is the panel crossing the middle of the viewport (one ScrollTrigger
  per panel, `start: "top 55%"`, `end: "bottom 55%"`).
- When the active step changes, tween the model state to that step's values over
  500 ms `power2.out`. No scrubbing.
- In step 5, shrink the stage to about 30% of the viewport so both option cards fit.

### 2.4 Reduced motion

No pin. The seven steps are stacked blocks next to a sticky stage that shows the finished
garment from the front with every print, not packed (`STORY_REST_X`).

---

## 3. "Одоо таны ээлж" interactive picker (`data-section="picker"`)

**Purpose**: the user tries it themselves.

**No pin.** Enter reveal: headline fade-up; the hoodie fades in while scaling
0.96 → 1; the text block slides in from the left 32 px and the picker card from the
right 32 px, both with fade.

**Interactions**

- Garment chips (Худи / Футболк / Свитшот): selected chip turns black; models
  cross-fade in 250 ms.
- Colour swatch: the body colour tweens in 250 ms, the blue ring moves to the clicked
  swatch, the colour name on the right of the label updates.
- Drag on the model rotates it. The hint "Чирж эргүүлнэ" fades out after the first drag.
- "Загвараа эхлэх" → page change to the Editor with the chosen garment and colour.

**Reduced motion**: no enter reveal; interactions still work, colour changes instantly.

---

## 4. Close-up "Чинийх." (`data-section="closeup"`)

**Purpose**: real product photography (no video is available), then one feature. Revised with
the product owner on 2026-12-04; replaces the full-screen photo design.

**Layout**: light studio backdrop `bg-studio` (`#EFEFEF`). Desktop: copy column on the left
(chapter "04 — Ойроос", headline "Чинийх." with the full stop in brand blue, a numbered
colourway legend, the feature card with crop marks at the bottom); on the right one large shot
(5:8) and three colourway cards (4:5) stacked from the top. Images and colourway names live in
`features/home/content.ts` (`closeUpShots`, files in `public/replacesection/`). Phones: chapter,
headline, large shot, the three cards in a row, feature card.

**Not pinned.** The section has its natural height and flows straight into its neighbours (no
full-screen pin, no gap). Desktop scrubs one timeline while the section scrolls in
(`start: top 85%` → `end: top 20%`, `scrub: 0.6`):

| t           | What happens                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| 0 → 0.45    | Large shot glides from half-way to the centre into its slot, scale 0.9 → 1                           |
| 0 → 0.8     | Inside it the photo eases out, scale 1.18 → 1 (slow push-out so the still feels alive)               |
| 0.1 → 0.45  | Chapter fades up; headline rises out of its mask (`yPercent 110 → 0`); legend fades in               |
| 0.3 → 0.74  | Colourway cards are dealt in from the right one by one (rotate 7° / 3° / −1° → 0), each photo easing |
|             | out; each card's legend line goes from 35% to full opacity as it lands                               |
| 0.65 → 0.85 | Feature card fades up 32 px                                                                          |

Hovering a card or a legend line highlights the pair (others desaturate slightly).
Phones: simple fade-ups per block. Reduced motion: final state, no animation.

---

## 5. Collections card stack (`data-section="collections"`, `data-card="1..4"`)

**Purpose**: browse four collections without a grid.

**Layout at rest**: left column (label, title, text, index list of four names, button).
Right: one card slot. All four cards live in that same slot, stacked.

Cards, in order: 1 Classic edition, 2 Limited edition, 3 University edition,
4 Сарын онцлох.

**Desktop**: pin, length `+=300%` (three transitions), `scrub: 0.6`.
The left column does not move.

For transition `k` (card `k+1` arriving), `p` in `[(k-1)/3, k/3]`:

- Incoming card: `translateY 110% → 0` during the first 80% of the range. It sits
  above the current card (higher z-index) and covers it.
- Current card: `scale 1 → 0.96`, `opacity 1 → 0.55` over the same span. Once fully
  covered, set `visibility: hidden`.
- Index list: the blue square marker and the dark text move to the incoming name when
  the incoming card passes halfway. Set `data-card`.
- "Next card" edges: two coloured strips peek out below the slot showing the next two
  cards' colours. Remove one each time a card arrives; none remain at card 4.

The slot has `overflow: hidden` on the section, not on the slot, so the incoming card
is visible rising from below the slot.

**Mobile**: same behaviour, pin length `+=240%`. The index is a horizontal row above
the card.

**Interactions**: clicking a card or its arrow → `/shop?category=<slug>`
(card 4 → that product's page). Clicking an index name scrolls to that card's position.

**Reduced motion**: no pin. Show the four cards as a 2×2 grid on desktop and a
vertical list on phones.

---

## 6. Shared designs ring (`data-section="ring"`)

**Purpose**: browse designs other students shared. Feature-flagged until the API exists;
use sample data.

**Structure (CSS 3D, not WebGL)**

```
.scene   { perspective: 1700px; }                 /* 1100px on phones */
.ring    { transform-style: preserve-3d;
           transform: rotateX(-4deg) rotateY(var(--theta)); }
.card    { position: absolute; backface-visibility: hidden;
           transform: rotateY(calc(var(--i) * 40deg)) translateZ(440px); }
           /* 9 cards, 40° apart. translateZ 250px on phones */
```

Card size 210 × 290 px desktop, 160 × 226 px phones.

**Scroll**: no pin. `--theta` goes from `12deg` to `-148deg` (four cards pass the
front) while the section travels from "top at viewport bottom" to "bottom at viewport
top". `scrub: 0.8`.

**Drag**: horizontal pointer drag adds to `--theta` (1 px = 0.25°), with inertia on
release, then snaps to the nearest card facing front. Drag offset and scroll offset add.

**Hover (desktop)**: the front card moves 20 px toward the viewer.
**Click**: opens that design in the Editor.

**View switch** (Тойрог / Галерей / Жагсаалт): build only Тойрог now. Render the other
two labels disabled.

**Reduced motion**: a horizontal scroll-snap row of flat cards.

---

## 7. Thread line (inside sections 5 and 6)

A single blue line that looks like it is being drawn as the user scrolls.

- One inline `<svg>` per section, absolutely positioned, full section size, behind the
  cards and in front of the background. `pointer-events: none`.
- Take the path data from the Figma layer named
  "Thread line (draws itself as the page scrolls)" in each section. Desktop and mobile
  have different paths.
- Stroke `#1F3FA8`, width 6 px (5 px on phones), round caps, no fill.
- Set `pathLength="1"`, `stroke-dasharray: 1`, and animate `stroke-dashoffset 1 → 0`.
- Section 5: tie it to the pin progress `p` (0 → 1).
- Section 6: scrub from "section top at 80% of viewport" to "section bottom at 60%".
  The small blue dot at the end of the line fades in when the offset reaches 0.

**Reduced motion**: line fully drawn, static.

---

## 8. Featured products (`data-section="featured"`)

No pin. Cards fade-up with stagger on enter.

- Hover (desktop): the image area cross-fades to the product's second photo.
- Heart toggles wishlist (local storage, feature-flagged).
- "+" opens a size picker sheet; choosing a size adds to cart and shows a toast.
- Card → product page.

---

## 9. Mission (`data-section="mission"`)

Replaces "Student videos" (2026-12-04, product owner): no student video is available, and the
slot now states the store's goal and principles. Design follows the product owner's reference
(a centred conference-site statement block).

**Layout**: white page, centred, max width ~768 px. A thin brand-blue line icon (`Target`), the
title in `type-mono-title` (Geist Mono light, uppercase, letter-spacing 0.28em, brand blue) on two
lines ("Зорилго &" / "зарчим", from `home.mission.titleLines`), then two centred paragraphs in
`type-body-m`/`lg:type-body-l`, `text-fg-secondary`.

**Motion** (once, when the section top reaches 75% of the viewport):

| t           | What happens                                                                 |
| ----------- | ---------------------------------------------------------------------------- |
| 0 → 0.5 s   | Icon pops in: scale 0.6 → 1, `y 8 → 0`, `back.out(2)`                        |
| 0.25 s →    | Title types out letter by letter, 70 ms per letter, each letter switching on |
| after title | Paragraphs fade up 16 px, 0.7 s each, 0.18 s apart                           |

The heading keeps its full text as its accessible name; per-letter spans are hidden from
assistive tech. Reduced motion: everything visible, no animation.

## 10. Packaged ending (`data-section="ending"`)

No pin. Label, headline and buttons fade up as they enter. The two packed products
(`public/packagedproducts/{hoodie,tshirt}.png`, transparent cut-outs) drop in from above the
section, scrubbed to the scroll (`scrub: 1.2`) from the stage's top meeting the viewport bottom
until its centre reaches 60% of the viewport: the hoodie falls 1.5 package heights turning from
−24° to its resting −6°, the T-shirt 1.9 heights from 17° to 3°, starting 18% later, both
`back.out(1.1)` so they settle with a slight give. The section clips them, so they appear from its
top edge and pass over the headline. A soft shadow under each grows from 30% and firms up as it
lands. Independently of the scroll each package floats 8 px and 1° on a 4 s loop, out of phase.

Buttons: "Загвараа эхлэх" → Editor (page change), "Бэлэн бараа үзэх" → `/shop`.

**Reduced motion**: packages at their resting angle, no drop, no float.

---

## 11. Page change: Home → Editor

Triggered by any "Загвараа эхлэх" button.

| Time          | What happens                                                                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 ms          | Button pressed. Lock scroll.                                                                                                                                                       |
| 0 – 450 ms    | A UFE-blue panel fixed to the viewport rises from the bottom until it covers the lower 62% of the screen (`power3.inOut`). The garment stays exactly where it is, above the panel. |
| 150 – 450 ms  | A white line draws across the panel left to right.                                                                                                                                 |
| 450 – 700 ms  | The panel finishes rising to cover the screen behind the garment. Navigate to `/editor/[slug]?color=…`.                                                                            |
| 700 – 1100 ms | Editor chrome fades in around the garment: top bar from above, tool rail and panel from the left 24 px, selection card from below. The blue panel fades out.                       |

Use the View Transitions API with `view-transition-name: garment` on the model
container in both routes. Fallback where unsupported: GSAP overlay for the panel, then
a normal route push.

**Reduced motion**: plain route change with a 150 ms cross-fade.

---

## 12. Order check and footer

Static. Form fields validate on submit; errors appear inline under the field.

---

## 13. Build order and how to verify

Build one section per commit, in this order: 0 (global setup) → 1 → 3 → 8, 9, 10
(simple reveals) → 5 → 7 → 4 → 6 → 2 → 11.

Sections 2 and 11 are last because they depend on the 3D component accepting outside
state.

For each pinned or scrubbed section add a Playwright test, desktop and mobile projects,
that:

1. Scrolls to the section start, then to 25%, 50%, 75% and 100% of its pin length.
2. Asserts the data attribute (`data-step`, `data-card`) at each point.
3. Scrolls back to the start and asserts the first state again.
4. Repeats with `reducedMotion: "reduce"` and asserts no element is pinned.

Before calling a section done, record a short screen capture of it being scrolled
forward and back on desktop and on a phone-sized viewport.
