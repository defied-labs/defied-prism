# @defied/prism-core

## 0.5.0

### Minor Changes

- a52b893: Switch is the first native-ready component (ADR-0001 phase 1):

  - **Core:** new `resolveRecipe(recipe, target, input)`, the pure resolver for native platforms. It applies a compiled native recipe for one element and returns plain values: dp lengths, `#rrggbbaa` colors from the active theme, inherited text (font size, line height ratio, color, system font), transitions and animations. Under reduced motion, duration tokens become 0ms, as `tokens.css` makes them on the web; literal durations (the Button spinner's 700ms) keep running on both. A boolean variant set to `false` selects no value, as the web writes no `data-` attribute for it. It throws on anything it can't resolve instead of rendering something different from the web. Also exported: the `NativeRecipe` / `ResolvedStyle` contract types and `NATIVE_STATES`.
  - **Core:** removed the unused `StyleResolver`, `StyleContext`, `ComponentTokens` and `StyleEngine` placeholder types.
  - **CLI (Switch):** the checked look now reaches the track and thumb through root → slot rules instead of the `--prism-switch-on` / `--prism-switch-travel` custom properties with `color-mix()` and `calc()`. Computed styles are unchanged in every size, state and theme (measured in Chromium for vanilla CSS and Tailwind). If you overrode `--prism-switch-on` or `--prism-switch-travel`, style the track and thumb directly instead.
    - Vanilla CSS and CSS Modules emit them as `@scope (.prism-switch:is(…)) to (.prism-switch) { :where(:scope).prism-switch:is(…) .prism-switch-track { … } }`: the root's state stops at a nested instance of the same component, with the specificity of `.prism-switch:is(…) .prism-switch-track`, also after lightningcss lowers the CSS for older targets. A slot must stay outside nested instances' roots. `@scope` needs Chrome/Edge 118+, Safari 17.4+, Firefox 146+. CSS Modules: verified with lightningcss (Vite's `css.transformer: "lightningcss"`, Turbopack); check your postcss-modules version renames classes inside `@scope (…)`.
    - Tailwind: the root carries a `prism-switch` marker class (keep it if you edit the classes) and the track and thumb use arbitrary variants such as `[.prism-switch:is(…)_&:not(:where(…))]:`. They match like vanilla CSS, except for three alternating nested levels (open > closed > open), where the innermost slot isn't styled.
  - **CLI (Tailwind, every component):** classes from a variant's lookup table now carry its attribute, e.g. `data-[size=sm]:px-prism-2`, so they weigh what the vanilla `[data-size="sm"]` selector does and win or lose against state classes as vanilla CSS does. The rendered element already carries the attribute; custom templates must keep `data-<variant>` on every slot a variant styles.
  - **CLI (every component):** variant values must be letters, digits, `-` or `_` (all shipped components already are); others now fail at build instead of producing a selector the browser drops. Root → slot rules can't contain parts yet, and two of them setting one slot property with equal specificity are rejected (Tailwind can't order them as CSS does).

- 756cead: Entry points for React Native:

  - **Core:** the native resolver is also exported from a new `@defied/prism-core/styles` entry, which has no DOM code and no tailwind-merge, so native bundles don't pull in the root barrel.
  - **React:** new `@defied/prism-react/native` entry with `useMachine`, `useControllableState` and `useComposedRefs`. It is the DOM-free subset for React Native templates. `useMachine` now imports from `@defied/prism-core/machine` instead of the root barrel.

### Patch Changes

- Updated dependencies [a52b893]
  - @defied/prism-tokens@0.4.0

## 0.4.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [fd3a70e]
  - @defied/prism-tokens@0.3.2

## 0.3.1

### Patch Changes

- fd3a70e: Tabs no longer widen the page:

  - Inactive panels used to wait translated beside the selected one so they could slide in. A translated box counts as scrollable overflow, so every Tabs added a horizontal scrollbar (a 1440px page scrolled to 2376px). Panels now rest untranslated; on a change only the incoming and outgoing panels slide (`data-motion="enter"` / `"exit"`), and the root clips overflow only while they move (`data-sliding`), so tab lists, tooltips and menus are never clipped at rest.
  - New `prism-swap-in` / `prism-swap-out` keyframes in tokens.css, and `_entering`, `_exiting`, `_sliding` recipe states in the style engine.
  - tokens.css defines every keyframes name once (now tested).
  - The release check also verifies that keyframes used by registry recipes exist in the tokens release `prism init` installs.

  Regenerate tabs (`prism add tabs`) and upgrade `@defied/prism-tokens` to pick it up.

- Updated dependencies [fd3a70e]
  - @defied/prism-tokens@0.3.1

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

- 552b488: Sidebar component (React + Vue):

  - `SidebarLayout`, `Sidebar` and `SidebarInset` form an app shell; a `SidebarTrigger` anywhere inside the layout toggles it.
  - On desktop, `collapsible="rail"` (default) shrinks it to icons with tooltips, `offcanvas` slides it fully away, `none` keeps it expanded. `side="right"` moves it to the other edge.
  - Below `collapseBelow` (default 768px) it becomes a modal panel: scroll lock, focus trap, Escape or an outside click closes it, and so does following a link.
  - Groups with labels, nested disclosure submenus, active links, icons and badges.
  - Recipes gain a `_collapsed` state (`[data-state="collapsed"]`).

- 2f5115b: Motion for components that changed state without animating:

  - Sidebar submenus grow open and shrink shut, so the entries below slide instead of jumping. A submenu that starts open doesn't animate on load.
  - Alert gains `open` (default `true`): set it false and the alert collapses out, then renders nothing; true grows it back. Removing the alert yourself still removes it instantly.
  - Avatar images fade in when they finish loading after the fallback showed; cached images appear at once.
  - Slider thumbs grow under the pointer and get a halo while dragged (`data-dragging` on the slider). The thumb position never eases, so dragging doesn't lag.
  - Data-table sort arrows turn over between ascending and descending.
  - New `useCollapse` hook (React + Vue), `measureCollapse` in core, `prism-expand` / `prism-collapse` keyframes in tokens, and a `_dragging` recipe state (`[data-dragging]`).

### Patch Changes

- 3062317: [*] Mobile Sidebar panel (below `collapseBelow`) spans the full viewport height again: the open/closed states reset the desktop column's `align-self: flex-start`, which shrank the fixed panel to its content. Desktop layout is unchanged.
- Updated dependencies [10c94d3]
- Updated dependencies [2f5115b]
- Updated dependencies [3062317]
  - @defied/prism-tokens@0.3.0

## 0.2.1

### Patch Changes

- Registry composition: pagination, data-table, combobox, command-palette and field now build on button, icon-button, checkbox, table, input, dialog and label. Primitives keep a caller's data-slot/data-state. Dialog gains overlayProps and unstyled. Tabs size to the largest panel and slide between panels; command palette and tooltip pop out of their trigger; radio indicator fades in. `prism add` notes when it keeps an installed dependency.

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component

### Patch Changes

- Updated dependencies [2ae56e9]
  - @defied/prism-tokens@0.2.0
