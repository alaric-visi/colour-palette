# Roadmap

A phased plan to take the Colour Palette Generator from a neat demo to a tool designers and developers reach for daily. Each phase ships something usable on its own, and earlier phases lay the groundwork later ones depend on.

**Guiding principles**

- **Useful over decorative.** Every feature should shorten the path from "I have a colour" to "it's in my project".
- **Colour accuracy is the product.** Palettes must look balanced to the eye and meet accessibility contrast, not just follow a formula.
- **Fast and keyboard-friendly.** Instant feedback, no spinners, every action reachable without a mouse.
- **Stay light.** Plain TypeScript until state complexity genuinely calls for a framework (decision point in Phase 3).

---

## Phase 0 — Foundation ✅ (done)

TypeScript port with strict typing, modular structure, unit tests, accessibility fixes and bug fixes. See README → "Changes from the original".

---

## Phase 1 — UX quick wins ✅ (done)

*Goal: remove friction from the core loop.*

Shipped as planned. The Generate button was removed rather than kept as optional, because the palette now updates live.

| Feature | Why |
| --- | --- |
| **Live regeneration** as the picker moves (throttled), so the Generate button becomes optional | Today you pick a colour and then must also press Generate — an unnecessary extra step |
| **Editable hex field** next to the picker that accepts pasted `#hex`, `rgb()`, `hsl()` and CSS named colours | The native picker is fiddly; most people paste a value from a design tool |
| **Shareable URLs** — state in the query string (`?c=ff6936&h=triadic`), with browser back/forward | Share a palette with a link; survives refresh |
| **Copy formats** — toggle HEX / RGB / HSL, plus "Copy all" | Developers need different formats; copying five colours one at a time is slow |
| **Keyboard shortcuts** — `Space` random, `1–4` harmony, `C` copy all, `Z`/`Shift+Z` undo/redo, `?` shortcut help | Fast exploration |
| **History with undo/redo** | "Random" is destructive today — a nice palette is lost with one click |
| **Contrast-aware swatch labels** — label text switches between light/dark by luminance, replacing the fixed black pill | Cleaner swatches, and the label is always readable |
| **Small state store** (`state.ts` with subscribe/notify) | Needed for history, URL sync and the features in later phases |

**Done when:** a user can paste a colour, browse harmonies with the keyboard, undo a mistake and share the result by URL, without touching a button they don't need.

---

## Phase 2 — Smarter colour generation ✅ (done)

*Goal: palettes that look balanced and pass accessibility checks.*

Shipped as planned. Notes: OKLCH is now the default model (old links without `m=hsl` open in OKLCH); colour names use the 139 distinct CSS named colours; locking Primary makes Random change the harmony instead.

| Feature | Why |
| --- | --- |
| **OKLCH-based generation** (keep HSL as a "Classic" option) | HSL lightness isn't perceptual — a yellow and a blue at the "same" lightness look very different. OKLCH gives evenly balanced palettes |
| **WCAG contrast checks** on every relevant pair (Text on Background, Text on Primary…) with AA/AAA badges | Shows at a glance whether a palette is usable for real UI |
| **Auto-fix contrast** — nudge Text/Background lightness until they hit AA (4.5:1) | The algorithm description promises "good contrast", but nothing enforces it today |
| **More harmonies** — split-complementary, tetradic/square, compound, shades | Broader creative range; one-line additions thanks to the data-driven `HARMONY_TYPES` |
| **Lock colours** — pin any swatch and regenerate the rest | The most-loved feature in comparable tools; enables iterative refinement |
| **Tonal scales** — expand each colour into a 50–950 ramp | What design systems and Tailwind themes actually need |
| **Colour names** (nearest named colour) | Easier to talk about and remember palettes |
| **Colour-vision simulation** — protanopia, deuteranopia, tritanopia, achromatopsia preview | Check the palette works for ~8% of men with colour-vision deficiency |

**Done when:** every default palette passes AA for Text-on-Background, and users can lock and refine colours.

---

## Phase 3 — Visual design overhaul ✅ (done)

*Goal: an interface that feels like a professional design tool and shows palettes in context.*

What shipped:

- **Design direction.** The chrome uses only true neutral greys (R = G = B), because colours are judged against a neutral surround and a tinted UI would bias how the palette looks. The palette is the one bold element: a swatch strip styled like a paint sample card.
- **Design tokens.** CSS custom properties for surfaces, ink, lines, status colours, type scale, spacing, radii and motion, with light and dark sets.
- **Typeface: Instrument Sans (variable, self-hosted)** instead of the Inter originally planned. Inter is the default choice for almost every interface. Instrument Sans has a width axis, so the colour names on the chips use a condensed cut while the rest of the UI uses the normal width. It also has tabular figures for colour values.
- **Layout.** A slim header, a sticky control panel (colour wheel, colour input, harmonies, options) and the main column (swatch strip, toolbar, mock-ups, contrast, scales). Below 900 px the panel becomes a bottom sheet with the essentials always in reach.
- **Interactive colour wheel.** Shows every palette colour by hue and colourfulness. Drag it, or use the arrow keys, to rotate the base hue; a whole drag is one undo step.
- **Live mock-ups.** A website hero, an app card, a form and a chart, all coloured by role. They use only the palette's real pairings, never blended shades that would invent contrast problems.
- **Adaptive chrome.** The interface accent comes from Primary, adjusted to 3:1 against the panels. The header mark and the browser-tab icon show the current palette.
- **Light and dark themes,** following the system by default, with a manual override that is remembered.
- **Motion.** One load-time reveal of the strip; palettes morph with the View Transitions API; copying gives in-place feedback. Everything respects reduced motion.
- **Help moved inline.** The About dialog is gone. Each harmony has a small diagram of its hue angles, and "Explain" toggles reveal the explanations in place.

**Framework decision: stay with plain TypeScript.** The app has one store, one subscriber and about a dozen small view modules that update the DOM in place. Rendering is cheap (a full re-render runs on every frame of a wheel drag without trouble), and no part of the UI has the deeply nested, frequently re-rendered state that a framework pays for itself on. Adding Preact, Lit or Svelte would add a dependency and a build concept without removing real complexity. Revisit if Phase 4's palette library needs list views with lots of item-level state.

**Accessibility results.** axe-core reports no WCAG 2.2 AA violations across light and dark themes, desktop and mobile, and four very different palettes. This excludes the mock-up pictures and the "Aa" contrast samples, whose text is incidental under WCAG 1.4.3. Lighthouse scores Performance 100, Best Practices 100 and Accessibility 96. The only failing Lighthouse audit is colour contrast on those deliberate samples: they show the palette's real weak pairings (for example Accent on Background), which is the point of them, and the contrast table states each ratio in accessible text. The roadmap's original target of 100 isn't reachable without hiding that information.

---

## Phase 4 — Save, import and export ✅ (done)

*Goal: get palettes into and out of real workflows.*

What shipped:

- **Palette library** in IndexedDB: save with a suggested name (from the colour names), tags and a favourite flag; search by name, tag, hex or harmony; edit; delete with an inline Undo. The Save button shows when the palette on screen is already saved. If the browser blocks storage, the library still works for the session and says so.
- **Export** to CSS variables, SCSS, Tailwind v4 (`@theme`), Tailwind v3 (`tailwind.config.js`), W3C design tokens (DTCG 2025.10 JSON, with sRGB components and a hex fallback), Adobe Swatch Exchange (`.ase`), and an SVG or PNG share card (1200×630, rendered at 2×). Code formats can include the 50–950 tonal scales and use HEX, RGB, HSL or OKLCH values. Each format has a live preview, Copy and Download.
- **OKLCH** is now also one of the copy and display formats.
- **Import from an image**: choose, drop or paste a photo. Colours are found with k-means clustering in OKLab, in a Web Worker on a downscaled copy (about 0.2 s for a 1600×1000 photo). Small but vivid accents are kept even when they're only a sliver of the image.
- **Import from colour codes**: paste hex, `rgb()`, `hsl()` or `oklch()` values in any layout, or a Coolors link. Pasting codes anywhere on the page opens the import.
- **Use one colour or all of them**: select an imported colour to make it the base, or build the whole palette. Roles are assigned automatically: Background is the most prominent very light or dark colour; Text is the muted colour with the best contrast on it; Primary is the most vivid; Secondary and Accent are the most different in hue. Imported roles are locked, missing roles come from the harmony, and Text is adjusted for AA when auto-fix is on.

Scope notes:

- **Figma:** no plugin, as agreed. The design tokens JSON is the route into Figma through token plugins.
- **Adobe Color links** contain only an ID, not the colours, so they can't be read without Adobe's servers. The import explains this and asks for the hex codes instead.
- **Measured against the goal** ("photo to Tailwind config in under a minute"): an automated run of choose photo → use colours → export Tailwind v4 → download takes about 1.3 seconds, so the limit is how fast a person clicks.

---

## Phase 5 — Platform and quality ✅ (done)

*Goal: production-grade reliability and reach.*

What shipped:

- **Testing.** 170 unit tests; 31 Playwright end-to-end tests against the production build; axe accessibility checks (WCAG 2.2 AA plus best practice) for the main page and every dialog in light, dark and mobile; visual regression snapshots.
- **CI/CD.** GitHub Actions run type-checking, unit tests, the build, end-to-end and accessibility tests, visual regression and a Lighthouse budget on every push and pull request, and attach the built site to each run. A second workflow deploys `main` to GitHub Pages, and a third regenerates visual baselines on demand.
- **Lighthouse budget.** Performance ≥ 90, accessibility ≥ 95, best practices ≥ 95, layout shift ≤ 0.05 on every run, no third-party requests, and size limits. Measured: performance 100, accessibility 97, best practices 100, layout shift 0.001.
- **PWA.** Installable, with a manifest, maskable icons and an Install button where browsers support it. It works fully offline after the first visit, photo import included, and asks before switching to a new version.
- **Internationalisation.** Every string is in one typed message catalogue. American English is generated by a tested spelling transform, colour names included ("Dark Slate Gray"), detected from the browser and switchable in the footer.
- **Privacy-respecting analytics.** Plausible events, off unless configured at build time, coarse feature-level events only, never palette data, and Do Not Track and Global Privacy Control respected, with a user switch.

Found and fixed along the way:

- **Layout shift.** Lighthouse showed the page jumping on load (CLS 0.25 in some runs; the median hid it). Two causes, both fixed: the palette strip rendered after first paint, and the web font changed how colour names wrapped. The budget now checks the worst run, not the median.
- **Flaky visual tests.** The "ready to work offline" message could appear in screenshots at random, so visual tests now run without the service worker.

Notes:

- **Per-PR preview URLs** need a hosting account (Netlify, Vercel or Cloudflare Pages). Until one is connected, each pull request's built site is downloadable from its CI run.
- **Visual baselines** are created by running the "Update visual baselines" workflow once after the first push, so they come from the CI browser.

---

## Phase 6 — Future ideas (to validate)

- Accounts and cloud sync for the palette library.
- "Palette from a description" (e.g. "calm autumn forest") using an LLM.
- Team sharing and collaborative palettes.
- A VS Code extension that uses the same core library (`src/colour`, `src/export` and `src/import` are framework-free and ready to extract as a package).

---

## Suggested order and dependencies

```
Phase 0 ──► Phase 1 ──► Phase 2 ──► Phase 3 ──► Phase 4 ──► Phase 6
                 │                     ▲
                 └─ state store ───────┘ (framework decision)
Phase 5 runs alongside, starting with CI in Phase 1 and E2E in Phase 3.
```

Phase 2 comes before the visual overhaul on purpose: the preview mock-ups and contrast badges in Phase 3 depend on reliable, contrast-checked palettes.
