---
"@defied/prism-tokens": patch
"@defied/prism-core": minor
"@defied/prism-style-engine": minor
"@defied/prism-cli": minor
---

Tabs gains a `motion` prop and no longer widens the page; recipe animations work under CSS Modules.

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
