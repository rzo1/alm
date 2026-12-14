# Original asset revision · 14 December 2026

- [Before/after comparison](comparison.html) — self-contained HTML with the earlier and revised model renders embedded.
- [Comparison image](comparison.png) — eight representative people/animal assets.
- [All 14 reference renders](reference-sheet.png).
- [Animation poses](poses-sheet.png) — walking, chopping, milking, grazing and running.
- [Geometry measurements](geometry.json).

These are actual browser renders of the game models. Lighting is identical between
the two versions; framing is fitted to each model. The images are not retouched.
The earlier version is the procedural asset pass immediately preceding the
continuous-mesh revision. See [asset provenance](../../../ASSET_PROVENANCE.md).

Validation: 167 model/pose checks passed, including every registered human look,
bind-pose consistency, skin weights, finite deformed vertices and skeleton cleanup
without disposing shared skin geometry. The game scene probe also rendered daylight,
night, rain and Low quality without browser errors. Local headless Chrome/Metal at
1440×810 measured 131.5–159.5 FPS in the three existing High-quality performance scenes.

Generate fresh reference renders with:

```sh
node build.mjs
node tools/probe-assets.mjs /tmp/alm-assets
node tools/compare-assets.mjs /path/to/earlier-renders /tmp/alm-assets art/reviews/original-assets
```
