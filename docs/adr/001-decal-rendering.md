# ADR 001 — Logo/text rendering: DecalGeometry (now) vs. UV texture composition (later)

**Status:** accepted for milestone 1 · revisit before production export

## Options

1. **Projected decals** (Drei `<Decal>` / three-stdlib `DecalGeometry`): each layer builds a small
   mesh by clipping the garment geometry with an oriented box around the hit point.
2. **UV composition**: draw all layers into a per-mesh canvas in UV space and use it as the
   material map.

## Decision

Use projected decals for the interactive editor.

- Independent of UV layout quality — works on the procedural reference model and on artist
  models with seams through print areas (e.g. a centre-back seam).
- Natural per-layer stacking, opacity, selection frame and hit testing (decals are raycastable).
- Cost is a geometry rebuild when a layer moves/resizes (≈ triangles within the projector box);
  at 24k-triangle garments this is well under a frame. Dragging updates only the dragged layer.

Trade-offs accepted: stretching on strongly curved areas (mitigated by limiting regions to
gentle areas and a shallow 5 cm projector depth), and z-fighting handled with polygon offset +
depth testing (Drei's default disables depth testing, which would show back prints through the
body — overridden).

UV composition remains the better basis for **manufacturing output** (flat, per-panel artwork),
so placement data is stored in a renderer-agnostic way (mesh-local point + normal + UV anchor).

## Verified

Orientation was verified visually (Playwright screenshots): Drei's default orientation mirrors
artwork; the plain `lookAt` frame renders upright and unmirrored (`lib/placement.ts`,
unit-tested in `placement.test.ts`).
