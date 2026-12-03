# Colour Palette Generator

A client-side, offline-first Progressive Web App for generating perceptually balanced, accessible five-colour interface palettes (`Primary`, `Secondary`, `Accent`, `Background`, `Text`) from a base colour, photo, or list of colour codes.

Built with **strict TypeScript** and **Vite 6** with **zero UI framework dependencies**—the only runtime dependency is the self-hosted `@fontsource-variable/instrument-sans` typeface.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Colour Engine & Algorithms](#colour-engine--algorithms)
  - [OKLab / OKLCH & Gamut Mapping](#oklab--oklch--gamut-mapping)
  - [Harmony Generation & Role Locking](#harmony-generation--role-locking)
  - [WCAG 2.x Contrast & Auto-Fix](#wcag-2x-contrast--auto-fix)
  - [Tonal Scales (50–950)](#tonal-scales-50950)
  - [Colour-Vision Deficiency Simulation](#colour-vision-deficiency-simulation)
- [Import, Export & Persistence Pipelines](#import-export--persistence-pipelines)
  - [Image Extraction (Web Worker + OKLab k-means++)](#image-extraction-web-worker--oklab-k-means)
  - [Code & URL Import](#code--url-import)
  - [Export Formats](#export-formats)
  - [Offline Library (IndexedDB)](#offline-library-indexeddb)
- [State Management & URL Serialisation](#state-management--url-serialisation)
- [PWA, i18n & Privacy-First Analytics](#pwa-i18n--privacy-first-analytics)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Getting Started](#getting-started)
- [Testing, Quality Budgets & CI/CD](#testing-quality-budgets--cicd)
- [Project Structure](#project-structure)
- [Extending the Application](#extending-the-application)

---

## Architecture Overview

The codebase enforces a strict separation between **pure, deterministic domain logic** (zero DOM or browser-global dependencies, fully unit-tested under Vitest) and a **thin imperative DOM layer**:

```
┌──────────────────────────────────────────────────────────────────────┐
│  Pure Domain Modules (no DOM)                                        │
│  src/colour/*   src/export/formats.ts   src/import/{extract,codes,   │
│                 assign}.ts   src/library/model.ts   src/state/*      │
│                 src/i18n/{messages,spelling}.ts   src/ui/shortcuts.ts│
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│  Application Bootstrap & State Store (src/main.ts, src/state/store)  │
│  • Preview vs. Commit updates   • 100-step undo/redo history         │
│  • URL query-string sync        • Single subscription render loop    │
└──────────────────────────────────┬───────────────────────────────────┘
                                   │
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│  UI & Platform Layer (src/ui/*, src/library/db.ts, src/export/png.ts)│
│  • Imperative DOM APIs (no innerHTML)   • Interactive hue wheel      │
│  • Live CSS-variable UI mock-ups        • IndexedDB + memory fallback│
│  • Web Worker image extraction          • Workbox PWA service worker │
└──────────────────────────────────────────────────────────────────────┘
```

### Adaptive Design System

`src/styles.css` defines light and dark design-token sets (surfaces, ink, borders, status colours, type scale, spacing, radii, and motion). All chrome surfaces use neutral greys so surrounding UI never tints perception of the active palette.

At runtime, `src/ui/theme.ts` and `src/ui/preview.ts` project the generated palette into CSS custom properties:

- `--accent` (and a dynamically rendered SVG tab favicon) track the palette's `Primary` role.
- Live interface mock-ups (website hero, app card, form, and chart in `index.html`) bind to `--m-primary`, `--m-secondary`, `--m-accent`, `--m-background`, `--m-text`, and their WCAG-derived `--m-on-*` foreground pairs.

---

## Colour Engine & Algorithms

### OKLab / OKLCH & Gamut Mapping

`src/colour/oklch.ts` implements Björn Ottosson's **OKLab / OKLCH** perceptual colour space (2020), converting 8-bit sRGB ↔ linear sRGB ↔ LMS cone responses ↔ OKLab ↔ cylindrical OKLCH (`L ∈ [0, 1]`, `C ≥ 0`, `h ∈ [0, 360)`).

When an OKLCH coordinate falls outside the sRGB gamut, `oklchToRgb()` preserves lightness (`L`) and hue (`h`) and performs a **24-iteration binary search** on chroma (`C`) to find the highest in-gamut chroma rather than clipping individual RGB channels.

### Harmony Generation & Role Locking

`src/colour/harmony.ts` defines eight data-driven harmony schemes, each mapping the adjusted base colour (`Primary`) to four derived variants (`Secondary`, `Accent`, `Background`, `Text`) via `(hueShift, satFactor, lightFactor)`:

| Harmony | Secondary | Accent | Background | Text |
| --- | --- | --- | --- | --- |
| `complementary` | `+180°`, `0.9×`, `0.7×` | `+180°`, `0.7×`, `0.5×` | `0°`, `0.5×`, `0.9×` | `0°`, `0.3×`, `0.2×` |
| `analogous` | `+30°`, `0.8×`, `0.6×` | `-30°`, `0.8×`, `0.8×` | `+15°`, `0.6×`, `0.9×` | `-15°`, `0.4×`, `0.2×` |
| `triadic` | `+120°`, `0.9×`, `0.6×` | `+240°`, `0.9×`, `0.4×` | `+60°`, `0.7×`, `0.8×` | `+180°`, `0.5×`, `0.2×` |
| `monochromatic` | `0°`, `0.9×`, `0.8×` | `0°`, `0.8×`, `0.6×` | `0°`, `0.6×`, `0.4×` | `0°`, `0.4×`, `0.2×` |
| `split-complementary` | `+150°`, `0.9×`, `0.7×` | `+210°`, `0.85×`, `0.55×` | `0°`, `0.45×`, `0.9×` | `+180°`, `0.3×`, `0.2×` |
| `square` | `+90°`, `0.85×`, `0.65×` | `+180°`, `0.9×`, `0.55×` | `+270°`, `0.5×`, `0.9×` | `0°`, `0.3×`, `0.2×` |
| `compound` | `+30°`, `0.85×`, `0.7×` | `+180°`, `0.9×`, `0.6×` | `+210°`, `0.5×`, `0.9×` | `0°`, `0.35×`, `0.2×` |
| `shades` | `0°`, `1.0×`, `0.75×` | `0°`, `1.0×`, `0.5×` | `0°`, `1.0×`, `1.3×` | `0°`, `1.0×`, `0.25×` |

- **Two colour models:** **OKLCH** (default; clamps base to `C ≥ 0.08`, `L ∈ [0.30, 0.92]`) and **Classic HSL** (clamps base to `S ≥ 0.40`, `L ∈ [0.20, 0.90]`, preserving exact parity with the original single-file algorithm).
- **Locks:** Any role can be pinned to a fixed RGB value. Pinning `Primary` causes Random (`Space`) to cycle to a new harmony rather than replacing the base colour.

### WCAG 2.x Contrast & Auto-Fix

`src/colour/contrast.ts` computes WCAG 2.x relative luminance (`0.2126 R + 0.7152 G + 0.0722 B` in linear sRGB) and contrast ratios (`1:1`–`21:1`), classifying pairs against **AA Large (3:1)**, **AA (4.5:1)**, and **AAA (7:1)**.

When **auto-fix contrast** is enabled, `ensureContrast()` walks OKLCH lightness in `0.01` increments (moving `Text` first, or `Background` if `Text` is locked) away from the opposing colour—reversing direction only if the extreme cannot meet the target—until `Text` on `Background` reaches **≥ 4.5:1**. Adjusted swatches are flagged (`adjusted: true`) in the UI.

### Tonal Scales (50–950)

`src/colour/scale.ts` expands every palette role into an 11-step Tailwind-style ramp (`50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950`) in OKLCH using perceptually spaced lightness targets (`0.975` down to `0.22`) and tapered chroma multipliers (`0.18` at `50`, peaking at `1.0` at `500`, tapering to `0.52` at `950`).

### Colour-Vision Deficiency Simulation

`src/colour/vision.ts` applies the full-severity dichromacy matrices from **Machado, Oliveira & Fernandes (2009)** in linear sRGB for `protanopia`, `deuteranopia`, and `tritanopia`, plus luminance projection for `achromatopsia`. Simulation affects display only—copied and exported values always use the true palette colours.

---

## Import, Export & Persistence Pipelines

### Image Extraction (Web Worker + OKLab k-means++)

1. `src/import/imageColours.ts` decodes and downsamples dropped, pasted, or selected images into RGBA pixel buffers.
2. `src/import/extract.worker.ts` runs `extractColours()` (`src/import/extract.ts`) off the main thread:
   - Ignores transparent pixels (`alpha < 128`) and quantises opaque pixels into 5-bit-per-channel RGB buckets weighted by frequency.
   - Runs **weighted k-means++** in OKLab (`k = 10`, up to `24` iterations) with a deterministic `mulberry32` PRNG seed so identical images yield identical palettes.
   - Merges perceptually close clusters (`OKLab ΔE < 0.045`).
   - Drops negligible clusters (`weight < 1.5%`) while explicitly retaining small, high-chroma accents (`C ≥ 0.12` and `weight ≥ 0.3%`).

### Code & URL Import

`src/import/codes.ts` parses pasted text containing `#hex` (3- or 6-digit), `rgb()`, `hsl()`, `oklch()`, CSS named colours, or Coolors share URLs. `src/import/assign.ts` maps extracted or pasted colours to semantic roles (`Primary` through `Text`) or uses a selected colour as the new base.

### Export Formats

`src/export/formats.ts` and `src/export/png.ts` support eight formats, with optional 50–950 tonal scales and selectable value notation (`HEX`, `RGB`, `HSL`, `OKLCH`) where applicable:

| Format | Extension | Kind | Tonal Scales | Value Format |
| --- | --- | --- | --- | --- |
| CSS Custom Properties | `.css` | Text | Yes | Yes |
| SCSS Variables | `.scss` | Text | Yes | Yes |
| Tailwind CSS v4 (`@theme`) | `.css` | Text | Yes | Yes |
| Tailwind CSS v3 Config | `.js` | Text | Yes | Yes |
| W3C Design Tokens (DTCG) | `.tokens.json` | Text | Yes | No (canonical hex/sRGB) |
| Adobe Swatch Exchange | `.ase` | Binary | Yes | No (32-bit float RGB) |
| SVG Share Card | `.svg` | Vector | No | Yes |
| PNG Share Card | `.png` | Canvas Bitmap | No | Yes |

### Offline Library (IndexedDB)

`src/library/db.ts` persists saved palettes (name, tags, favourite flag, timestamps, and full `PaletteState`) in IndexedDB (`colour-palette` v1, object store `palettes`, indexed on `updatedAt`). If IndexedDB is unavailable or blocked (e.g. restricted private browsing), `openLibrary()` transparently falls back to an in-memory store.

---

## State Management & URL Serialisation

`src/state/store.ts` holds `PaletteState` (`base`, `harmony`, `model`, `fixContrast`, `locks`). View-only preferences (copy format, vision simulation, theme, locale) live outside the store so they do not pollute undo history or shareable links.

- **Preview updates** (dragging the colour picker or wheel, typing a valid colour) re-render immediately without pushing history entries or mutating the URL.
- **Commit updates** (releasing a drag, pressing `Enter`, `Random`, changing harmony/model/locks, undo/redo) push to the bounded 100-step undo/redo stack (`src/state/history.ts`) and synchronise the address bar via `src/state/url.ts`.

### Compact Query-String Schema

```text
?c=ff6936&h=triadic&m=hsl&fc=0&l=p,s0b9ccd,t281a16
```

- `c`: 6-digit hex base colour (always present)
- `h`: harmony id (always present)
- `m`: colour model (`hsl`; omitted when default `oklch`)
- `fc`: auto-fix contrast (`0`; omitted when default `1`)
- `l`: comma-separated role locks (`p`, `s<hex>`, `a<hex>`, `b<hex>`, `t<hex>`)

---

## PWA, i18n & Privacy-First Analytics

- **Offline & Installable PWA (`vite.config.ts`, `src/ui/pwa.ts`):** `vite-plugin-pwa` generates a Workbox service worker (`registerType: "prompt"`) precaching all `.js`, `.css`, `.html`, `.woff2`, `.png`, `.svg`, and `.webmanifest` assets, including the image-extraction worker. Updates prompt the user to reload rather than interrupting active work. Relative `./` base paths allow deployment at any sub-path (overridable via `BASE_PATH`).
- **British & American English (`src/i18n/`):** All UI copy lives in `src/i18n/messages.ts` (`en-GB`). `en-US` is derived via a tested spelling transform (`src/i18n/spelling.ts`) plus explicit overrides. Static HTML uses `data-i18n`, `data-i18n-html`, and `data-i18n-attr`; runtime scripts call `t(key, params)`.
- **Optional Plausible Analytics (`src/analytics.ts`):** Disabled by default (zero third-party requests in standard builds). Enable at build time with:
  ```bash
  VITE_PLAUSIBLE_DOMAIN=your-site.example npm run build
  # Optional self-hosted endpoint:
  VITE_PLAUSIBLE_ENDPOINT=https://stats.example.org VITE_PLAUSIBLE_DOMAIN=your-site.example npm run build
  ```
  Only coarse feature events are emitted; palette colours, names, and query strings are never transmitted. Honours `Do Not Track`, `Global Privacy Control`, and an in-app footer opt-out.

---

## Keyboard Shortcuts

Press `?` anywhere in the app to open the shortcut reference.

| Key | Action |
| --- | --- |
| `Space` | Random base colour (or random harmony when Primary is locked) |
| `1`–`8` | Select harmony type |
| `C` | Copy whole palette |
| `F` | Cycle copy format (`HEX` → `RGB` → `HSL` → `OKLCH`) |
| `M` | Toggle colour model (`OKLCH` / `Classic`) |
| `A` | Toggle auto-fix text contrast |
| `V` | Cycle colour-vision deficiency simulation |
| `S` | Save current palette to library |
| `L` | Open palette library |
| `E` | Open export dialog |
| `I` | Open import dialog (image or colour codes) |
| `Z` / `⌘Z` / `Ctrl+Z` | Undo |
| `Shift+Z` / `⇧⌘Z` / `Ctrl+Y` | Redo |
| `?` | Toggle keyboard shortcut help |

---

## Getting Started

Requires **Node.js 20+** (CI runs Node.js 22).

```bash
npm install
npm run dev        # Vite dev server at http://localhost:5173
```

### Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server with HMR (service worker disabled in dev) |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle + PWA into `dist/` |
| `npm run preview` | Serve the production `dist/` build locally on `http://localhost:4173` |
| `npm run typecheck` | Run strict TypeScript type-checking without emitting files |
| `npm test` | Run Vitest unit test suite |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run test:e2e` | Run Playwright desktop, mobile, and axe accessibility tests against `dist/` |
| `npm run test:visual` | Run Playwright visual regression suite (`@visual`) |
| `npm run test:visual:update` | Update local visual regression baselines |
| `npm run lighthouse` | Run Lighthouse CI assertions against `dist/` |
| `npm run check` | Run `typecheck`, unit tests, and E2E tests sequentially |

For first-time Playwright runs, install Chromium:

```bash
npx playwright install chromium
```

---

## Testing, Quality Budgets & CI/CD

- **Unit Tests (`src/**/*.test.ts`):** Vitest with `jsdom` and `fake-indexeddb` covering OKLab/OKLCH gamut mapping, HSL parity, WCAG contrast/auto-fix, parsing, k-means extraction, every exporter, IndexedDB library operations, state/URL serialisation, shortcuts, i18n spelling transforms, and analytics privacy gates.
- **E2E & Accessibility (`tests/*.spec.ts`):** Playwright tests against the production build validating desktop & mobile flows, offline PWA execution, file export parsing, zero third-party network requests, and automated **WCAG 2.2 AA** audits via `@axe-core/playwright` across light/dark themes and every modal dialog.
- **Lighthouse CI Budgets (`lighthouserc.json`):**
  - Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95
  - Cumulative Layout Shift ≤ 0.05 (pessimistic across 3 runs)
  - Scripts ≤ 160 KB, Fonts ≤ 90 KB, Total page weight ≤ 450 KB
  - Third-party requests = `0`
- **GitHub Actions (`.github/workflows/`):**
  - `ci.yml`: Type-check, unit tests, production build (uploads `site` artifact), Playwright E2E + axe, visual regression, and Lighthouse CI.
  - `deploy.yml`: Builds and deploys `dist/` to GitHub Pages on pushes to `main` (supports optional `PLAUSIBLE_DOMAIN` and `PLAUSIBLE_ENDPOINT` repository variables).
  - `visual-baselines.yml`: Manual workflow to regenerate CI-matched visual regression snapshots.

---

## Project Structure

```text
index.html                   App shell & live UI mock-up markup
vite.config.ts               Vite 6, Vitest, and Workbox PWA configuration
tsconfig.json                Strict TypeScript config (ES2022, exactOptionalPropertyTypes, etc.)
playwright.config.ts         Playwright projects: desktop, mobile, visual
lighthouserc.json            Lighthouse CI performance, a11y, and byte-size budgets
public/                      SVG favicon and PWA icons (192, 512, maskable, apple-touch)
.github/workflows/           CI, GitHub Pages deploy, and visual-baseline workflows
src/
  main.ts                    Bootstrap: store wiring, render loop, event bindings
  types.ts                   Core types (RGB, HSL, HarmonyType, PaletteState, Locks…)
  styles.css                 Design tokens (light/dark), layout, components, mock-ups
  analytics.ts               Optional cookieless Plausible client
  colour/                    Pure colour science modules + *.test.ts
    oklch.ts                 OKLab/OKLCH transforms + 24-step chroma-reducing gamut map
    convert.ts               Hex ↔ RGB ↔ HSL conversions, hue normalisation
    harmony.ts               Data-driven harmony rules + generatePalette()
    contrast.ts              WCAG 2.x luminance, ratios, levels, ensureContrast()
    checks.ts                Interface contrast pairings for the contrast panel
    scale.ts                 11-step 50–950 OKLCH tonal scales
    vision.ts                Machado et al. (2009) CVD simulation matrices
    parse.ts                 Hex / rgb() / hsl() / oklch() parser + CSS resolver hook
    format.ts                HEX, RGB, HSL, OKLCH formatters
    names.ts                 Nearest CSS named colour (perceptual OKLab ΔE)
  export/
    formats.ts               CSS, SCSS, Tailwind v4/v3, DTCG JSON, ASE binary, SVG card
    png.ts                   Canvas-rendered PNG share card
  import/
    extract.ts               Seeded k-means++ colour clustering in OKLab
    extract.worker.ts        Web Worker wrapper for off-thread extraction
    imageColours.ts          Image decoding/downsampling + worker bridge
    codes.ts                 Colour code & Coolors URL parser
    assign.ts                Role assignment for imported colour sets
  library/
    model.ts                 SavedPalette schema, filtering, tags, naming
    db.ts                    IndexedDB persistence with in-memory fallback
  state/
    history.ts               Bounded undo/redo stack (100 entries)
    store.ts                 Preview/commit state container + subscriptions
    url.ts                   Compact query-string reader/writer
  i18n/
    messages.ts              British English source catalogue
    spelling.ts              Automated en-GB → en-US spelling transform
    index.ts                 Locale detection, t(), static DOM translation
  ui/
    dom.ts                   Typed DOM lookup & element builder helpers
    paletteView.ts           Swatch strip with in-place updates & copy feedback
    wheel.ts                 Interactive pointer + keyboard hue wheel
    harmonyPicker.ts         Harmony selector with hue-angle diagrams
    colourInput.ts           Native picker + free-text colour input binding
    canvasResolver.ts        Browser CSS colour parser bridge for named colours
    preview.ts               CSS custom property projection into live mock-ups
    theme.ts                 Light/dark mode, adaptive accent, dynamic favicon
    contrastView.ts          WCAG contrast audit table
    scaleView.ts             50–950 tonal scale panel + CSS export
    exportDialog.ts          Export modal (live preview, copy, download)
    importDialog.ts          Import modal (image drop/paste + colour codes)
    libraryView.ts           Saved palette drawer & save dialog
    segmented.ts             Accessible radio-button group control
    shortcuts.ts             Pure keyboard shortcut dispatcher
    modal.ts                 Accessible dialog (focus trap, Escape, focus restore)
    notification.ts          Toast notification manager
    clipboard.ts             Clipboard API with legacy fallback
    download.ts              Blob file downloader
    icons.ts                 Inline SVG icon library
    pwa.ts                   Service worker lifecycle, update prompt, install button
tests/                       Playwright E2E, a11y, and visual specs + fixtures
```

---

## Extending the Application

- **Add a harmony scheme:** Add its ID to `HARMONY_TYPE_IDS` in `src/types.ts`, define its four `Variant` tuples in `HARMONY_TYPES` (`src/colour/harmony.ts`), and add its label/description to `src/i18n/messages.ts`. Selector controls, angle diagrams, and TypeScript exhaustiveness checks update automatically.
- **Add an export format:** Register the format ID and metadata in `EXPORT_FORMATS` / `EXPORT_INFO` in `src/export/formats.ts`, implement its serialiser, and add its label/description to `src/i18n/messages.ts`.
- **Add a locale:** Add a translated message catalogue matching the keys in `src/i18n/messages.ts` and register the locale in `src/i18n/index.ts`.

See [ROADMAP.md](./ROADMAP.md) for project milestones and completed phases.
