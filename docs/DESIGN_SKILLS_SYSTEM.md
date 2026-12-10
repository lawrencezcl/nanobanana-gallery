# BananaGallery.art Design Skills Constitution

Distilled directly from the 10 open-source GitHub Design Skills repositories and applied systematically across BananaGallery.art.

## 1. Hallmark (`Nutlope/hallmark`) — Hard Anti-Slop Floor
- **Semantic Tokens at `:root` / `.dark`**: Every canvas, surface, ink, hairline, shadow, and accent flows through CSS custom properties.
- **No `transition-all` or Layout Animations**: Animate only compositor-safe properties (`transform`, `opacity`, `background-color`, `border-color`, `color`, `box-shadow`).
- **Safe Horizontal Clip**: `overflow-x: clip` on `html` and `body` (never `overflow-x: hidden` or `100vw`).
- **No Generic Eyebrows or Tracked-Caps Shouting**: Lead directly with purposeful typography (`text-wrap: balance` on headings, `text-wrap: pretty` on prose).
- **1280×800 Hero Viewport Presence**: Headline, concise value sentence, search/primary action, and dominant hero visual all fit cleanly above the fold.

## 2. Jakub's Skills (`jakubkrehel/skills`) — UI Polish, Motion, Typography & Color
- **Concentric Radius Math**: Nested surfaces satisfy `r_outer = r_inner + padding` (e.g., `rounded-2xl` outer + `p-2.5` -> `rounded-lg` inner).
- **Layered Elevation Shadows + Hairline Borders**: Use subtle multi-layer `box-shadow` for gallery elevation while keeping hairline borders for structural boundaries, selected states, and 3:1 form inputs.
- **High-Frequency Motion Discipline**: Routine hovers and tabs settle in `<= 150ms` with `cubic-bezier(0.16, 1, 0.3, 1)` and tactile `active:scale-[0.97]` press feedback.
- **Typography Hygiene**: `font-variant-numeric: tabular-nums` on every counter; weight >= 400 below 18px; `16px` mobile input font size (`text-base sm:text-sm`) to prevent iOS Safari zoom.

## 3. UI/UX Pro Max (`nextlevelbuilder/ui-ux-pro-max-skill`) & Taste Skill (`Leonxlnx/taste-skill`)
- **Monograph Gallery Canvas**: Warm-neutral archival paper (`#FAF9F6`) in Daylight mode and obsidian studio (`#08080A`) in Darkroom mode (<5% neutral saturation), letting curated Nano Banana photography provide all color.
- **60-30-10 Color Discipline**: 60% neutral canvas, 30% structural media framing, 10% Banana Gold (`#F5C400`) reserved strictly for primary actions and active focal states.

## 4. Scroll World (`oso95/scroll-world`) & Frontend Slides (`zarazhangrui/frontend-slides`)
- **Scroll-Linked Hairline & Clamped Parallax**: GPU-composited `scaleX` reading progress hairline under the sticky top bar + subtle clamped `translate3d` depth on the hero stage, cleanly disabled under `prefers-reduced-motion: reduce`.
- **Keyboard-Driven Editorial Stage**: Left/Right arrow navigation for hero slides and lightbox inspection.

## 5. Diagram Design (`cathrynlavery/diagram-design`) & Archify (`tt-a1i/archify`)
- **Branded Inline SVG Architecture Diagrams**: Publication-grade interactive 4-stage pipeline diagram tracing 15 open-source datasets through dual-layer dedup, SFW/taxonomy balancing, and 36-shard edge delivery — styled natively in BananaGallery tokens.
- **Proportional Prompt Composition Bar**: Interactive horizontal stacked distribution bar inside the prompt detail modal with one-click category spotlighting.

## 6. Google Stitch Skills (`google-labs-code/stitch-skills`) & AI Website Cloner (`JCodesMore/ai-website-cloner`)
- **Token-Driven Design System Governance**: Strict 3-zone top bar contract, single dominant focal anchor per viewport band, zero dead controls, and mandatory real-browser Playwright visual verification across desktop, darkroom, interactive modals, and mobile.
