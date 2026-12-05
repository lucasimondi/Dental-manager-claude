# POL-AI-010-ICON — approved phone icon

PO approved the blue/turquoise faceted gem proposal on 2026-10-06: “Ok, produci”.
This is an exact mechanical export of that raster, not a new logo generation.

## Assets and identity

- `public/poliedron-v2-180.png`: iPhone apple-touch icon.
- `public/poliedron-v2-192.png`: Android small icon and dedicated favicon.
- `public/poliedron-v2-512.png`: Android large icon.
- `public/poliedron-v2-maskable-512.png`: same full-bleed opaque artwork, maskable purpose.
- Dedicated HTML, manifest and offline bootstrap use the same v2 assets.
- Root Poliedra brand, manifest, PWA ID/start URL/scope and backend are unchanged.
- Old icons remain available; versioned URLs avoid reusing old asset-cache keys.

The faceted symbol stays within the central 80%-diameter safe circle. No rounded
corners or OS mask are baked into the PNG. Visual QA at 60px, circular and rounded
masks preserves the gem. This does not substitute for physical-device testing.

## Provenance and reproduction

Approved source: 1254×1254 PNG, opaque blue gradient background and turquoise gem.
Source SHA-256: `79debcb8fbea607c5be9d474cda2fc6938ca91826ab6e9b1055274a0d8e182c2`.
The approved original is the image delivered in the conversation; it is not
bundled in the app. Re-export using ImageMagick 6:

```sh
bash scripts/export-poliedron-icon.sh /absolute/path/to/approved-square.png
```

Lanczos resize, sRGB, opaque RGB8 PNG; metadata removed. No crop or redesign.
512px and maskable SHA-256:
`d25b8829b9c52c93db85d6fa69568f07c1412fd1178fdfe930c0fe9a2eba7c10`.

## Verification and release

`npm test`: 939/939 PASS, including two icon regression checks.
`npm run build`: PASS with existing bundle-size warning.
All four v2 icons are present in `dist` and Workbox precache.
`git diff --check`: PASS. No physical installation/live authenticated smoke claimed.

Merge requires PO approval. After release, check a fresh Home-screen install on
iPhone and Android; existing installed-icon refresh is OS-dependent and not
verified here. Revert this frontend commit to restore old references: no data
rollback, migration, Edge deploy, permission or financial change required.

## v3 — Gemma pastello (2026-12-05)

PO request 2026-12-05: "Lavoriamo su icona, sulla mia e poi su quella di app bimbe…";
after the proposals canvas the PO chose «Gemma pastello» ("Gemma pastello").
- Same 10-facet gem geometry, peach/pink/lilac facets on cream `#FFF1E8`.
- Source: `scripts/poliedron-v3-gemma-pastello.svg` (vector), rendered at 1024 px
  with Chromium (SHA-256 `0a3825c454ece89c389d062df86221c57c096e39c31ab9044c71a2c486b6f45d`), exported with
  `bash scripts/export-poliedron-icon.sh <png>` (now writes `poliedron-v3-*`).
- 512 and maskable SHA-256: `a511092178425bdd47f5b6bae478800d86fdda6971ba55be15a9bd563c1ec1ca`.
- Gem inside the central 80%-diameter safe circle (farthest vertex 30/100 from centre).
- All v2 references (Studio Poliedron entry, Personal manifests/HTML/notifications,
  in-app marks) now point to v3; v2 files stay in `public/` for rollback.
- Rollback: revert the commit (references go back to v2).
