# Mimar AI — plan, 3D, quantities and interior design

Arabic / Hebrew / English app for engineers and home owners:

- **Plan**: draw rooms, drag and resize, doors and windows; upload a plan as **PDF or image** and trace over it.
- **3D**: live model with furniture, roof toggle, room labels.
- **Bill of quantities**: concrete (slab, beams, columns, footings, tie beams, blinding), steel, blocks 20/10, mortar,
  plaster, paint, tiles, skirting, doors/windows, with cost. Every assumption and price is editable and each line shows its formula.
  Export CSV (Excel), print to PDF.
- **Interior design**: six styles per room or whole home; AI proposals from a room photo.
- **AI assistant** (Claude): reads plans from PDF/photo into rooms, edits the project on request, explains quantities.
  Needs an Anthropic API key (Settings; stored on the device only).

## Develop

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # geometry, quantities and assistant-action tests
npm run build        # dist/ (GitHub Pages, Android)
npm run build:single # dist-single/index.html — one self-contained file
```

Code: `src/model` (geometry, quantities, styles, sample), `src/three/House3D.tsx`, `src/ui/*` (screens), `src/ai` (Claude client + actions), `src/i18n`.

## Publish

- `.github/workflows/android.yml` builds `Mimar.apk` on every push → Releases → `latest`.
- `.github/workflows/pages.yml` publishes the installable web app (enable Settings → Pages → Source: GitHub Actions).

## Before charging customers

- The AI key is the customer's own for now. For a paid product, move AI calls to a small server so your key stays private, and add accounts + subscriptions.
- Quantities are estimates from the plan and the assumptions; they do not replace a structural design.
