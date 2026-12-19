# @defied/prism-tokens

## 0.4.1

### Patch Changes

- 4435a3e: **The npm page links to the docs site.** The homepage of each of these packages is now https://prism.defied.dev instead of the GitHub README; the repository link still goes to GitHub. `@defied/prism-react-native` keeps the README until the site documents it.

## 0.4.0

### Minor Changes

- a52b893: New `@defied/prism-tokens/tokens.native.json`: every token normalized for platforms without CSS (React Native first), so a native runtime never parses a CSS string.

  - Lengths in dp (16 per rem), colors as `#rrggbbaa`, durations in ms, easings as bezier arrays, shadows as `{ x, y, blur, spread, color }` layers, line heights as a multiplier of the font size, font weights as `"100"`–`"900"`.
  - Fonts map to the platform's system font (`null`); the native runtime picks the monospace face.
  - The portable keyframes (`spin`, `fade-in`, `fade-out`, `scale-in`, `scale-out`, `pulse`, `pop-in`, `countdown`) ship as frames of opacity and transform, kept equal to their tokens.css definitions by a test.
  - The build fails on any value it can't normalize, instead of shipping something native would read differently.
  - Also exported from the package entry: `buildTokensNative()`, `NATIVE_KEYFRAMES`, `NATIVE_FONTS`. `tokens.css`, `tailwind.css` and `tokens.json` are unchanged.

## 0.3.2

### Patch Changes

- fd3a70e: Tabs gains a `motion` prop and no longer widens the page; recipe animations work under CSS Modules.

  - **Behavior change:** Tabs panels now cross-fade by default instead of sliding. Pass `motion="slide"` to keep a slide.
  - `motion="cross-fade" | "slide" | "none"` (default `"cross-fade"`) sets how panels change. Cross-fade transitions opacity: paint only, so nothing is clipped or overflows, and an interrupted fade reverses from where it is. Only the panel fading out transitions visibility, so the active panel hides at once with a hidden ancestor. Slide moves the incoming panel in from the side of the selected tab and the outgoing one out the other way. None switches instantly. All three respect `prefers-reduced-motion`. Every Tabs slot carries `data-motion`.
  - Inactive panels used to wait translated beside the selected one so they could slide in. A translated box counts as scrollable overflow, so every Tabs added a horizontal scrollbar (a 1440px page scrolled to 2376px). Panels now rest untranslated and unclipped in every mode.
  - Slide: only the two swapping panels move (`data-swap="enter"` / `"exit"`), and the root clips only while they do (`data-sliding`), with a 4px clip margin so focus rings stay visible. The outgoing panel inherits visibility instead of forcing itself visible, so a hidden ancestor (an inactive outer panel, a closed sidebar) still hides it. A change in the middle of a slide slides the new panel in without restarting the half-entered one. A slide ends at once if the incoming panel runs no animation (animations reset, keyframes missing), and after 2s if `animationend` never arrives.
  - Panels no longer carry a resting `clip-path`, which cut box shadows and non-portaled popovers inside a panel.
  - CSS Modules: bundlers (postcss-modules in Vite/webpack, lightningcss in Turbopack) renamed the keyframe names in recipe `animation` declarations to hashed local names with no keyframes, so no component animated under CSS Modules (dialog, drawer, select, toast, tabs…). The modules target now passes animation values through a custom property (`--prism-animation-value`), which bundlers leave alone, so the global tokens.css keyframes run. Run `prism sync` to regenerate CSS Modules styles.
  - New `prism-swap-in` / `prism-swap-out` keyframes in tokens.css, and `_entering`, `_exiting`, `_sliding`, `_inactive` recipe states in the style engine.
  - tokens.css defines every keyframes name once (now tested).
  - The release check also verifies that keyframes used by registry recipes exist in the tokens release `prism init` installs.

  Regenerate tabs (`prism add tabs`) and upgrade `@defied/prism-tokens` to pick it up.

## 0.3.1

### Patch Changes

- fd3a70e: Tabs no longer widen the page:

  - Inactive panels used to wait translated beside the selected one so they could slide in. A translated box counts as scrollable overflow, so every Tabs added a horizontal scrollbar (a 1440px page scrolled to 2376px). Panels now rest untranslated; on a change only the incoming and outgoing panels slide (`data-motion="enter"` / `"exit"`), and the root clips overflow only while they move (`data-sliding`), so tab lists, tooltips and menus are never clipped at rest.
  - New `prism-swap-in` / `prism-swap-out` keyframes in tokens.css, and `_entering`, `_exiting`, `_sliding` recipe states in the style engine.
  - tokens.css defines every keyframes name once (now tested).
  - The release check also verifies that keyframes used by registry recipes exist in the tokens release `prism init` installs.

  Regenerate tabs (`prism add tabs`) and upgrade `@defied/prism-tokens` to pick it up.

## 0.3.0

### Minor Changes

- 10c94d3: Next.js and consumer-override fixes:

  - Generated React components that use hooks, context or handlers start with `"use client"`, and `@defied/prism-react` ships as a client module, so they work in Next.js server components.
  - Button `asChild` styles a link (plain `<a>`, Next.js `<Link>`, router links) as a button; `disabled` and `loading` become `aria-disabled` and block activation.
  - Badge `status="primary"` uses the brand color, with new `primary-subtle`, `primary-subtle-fg` and `primary-border` tokens derived from `primary` by `prism theme`.
  - Link `asChild` + `external` keeps the "(opens in a new tab)" text inside the child.
  - Tailwind target: `className` overrides now replace Prism's classes instead of stacking (arbitrary-value utilities such as `bg-(--badge-bg)` instead of arbitrary properties).
  - `prism init` finds the stylesheet your app entry imports (e.g. `src/app/index.css`).
  - Generated components pass Biome's recommended rules.
  - Component manifests: `metadata.since` (the release a component first shipped in, stamped by `pnpm version`) replaces the unused `metadata.version`. Manifests from older registries that still carry `version` keep working.

- 2f5115b: Motion for components that changed state without animating:

  - Sidebar submenus grow open and shrink shut, so the entries below slide instead of jumping. A submenu that starts open doesn't animate on load.
  - Alert gains `open` (default `true`): set it false and the alert collapses out, then renders nothing; true grows it back. Removing the alert yourself still removes it instantly.
  - Avatar images fade in when they finish loading after the fallback showed; cached images appear at once.
  - Slider thumbs grow under the pointer and get a halo while dragged (`data-dragging` on the slider). The thumb position never eases, so dragging doesn't lag.
  - Data-table sort arrows turn over between ascending and descending.
  - New `useCollapse` hook (React + Vue), `measureCollapse` in core, `prism-expand` / `prism-collapse` keyframes in tokens, and a `_dragging` recipe state (`[data-dragging]`).

### Patch Changes

- 3062317: `prism theme` / `prism init --primary` theme files no longer depend on which tokens.css version is installed:

  \[_] The colors you set and everything derived from them (primary-fg/hover/active, primary-subtle, primary-subtle-fg, primary-border, ring, link, link-hover) are always written, even when they equal the CLI's bundled defaults. Before, `--dark-primary #1db6a5` matched the new teal defaults and wrote empty dark sections, and `primary-fg` was dropped, so apps on an older tokens.css lost the teal in dark mode
  \[_] Sections with no colors are left out instead of written as empty blocks
  \[+] Added `themedTokens(overrides)` to @defied/prism-tokens: the tokens a theme sets from its overrides
  \[+] Added theme-command integration tests covering --primary, --dark-primary and both together

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component
