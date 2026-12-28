# @defied/prism-core

## 0.6.0

### Minor Changes

- ffee0e7: **Fixes for bugs that only show in a real browser, in React and Vue.** Run `prism sync` to regenerate installed components with these changes.

  - **Dialog and Drawer return focus to what opened them.** Closing one left focus on `<body>`: the trigger was focused while the page was still `inert`, which browsers ignore. This fix is in `@defied/prism-core`, so updating the package is enough for components you already have. Regenerated ones also return it when an `autoFocus` field took focus first, and when the trigger never had it (Safari doesn't focus a clicked button).
  - **Dialog and Drawer don't move focus when `closeOnEscape` or `closeOnOutsideClick` changes while open.** With `closeOnOutsideClick={!dirty}`, the first keystroke sent focus back to the first field.
  - **Dialog and Drawer can be server-rendered with `defaultOpen`.** The page failed to hydrate. The content now renders right after hydration. In Vue, a server-rendered page with a closed Dialog or Drawer had the same problem.
  - **Releasing the pointer away from a Button no longer clicks it**, as with a native button.
  - **Calendar doesn't read the date while prerendering.** `next build` failed on it with Cache Components on, and a page built on an earlier day failed to hydrate. Today is now marked after hydration. Until then, a Calendar without `value`, `defaultValue`, `month`, `defaultMonth` or `today` shows an empty five-week month, so it changes height if this month has four or six.
  - **Select, Combobox, DropdownMenu, Popover and Tooltip stay on screen.** They are positioned with [Floating UI](https://floating-ui.com): they flip to the other side when there is no room (a popup beside its trigger moves above or below it on a narrow screen), slide to stay in the viewport, scroll when they are taller than the space left, and are no longer clipped by a scrolling container such as a DataTable. They stay where they were in the DOM, with no portal.
  - **Combobox shows and submits its real value.** A controlled `value` now wins when the app doesn't accept a change. A value whose item loads later shows its text once the item appears, and keeps it if the item goes away. Typed text that isn't an item goes back to the selected item's text when focus leaves or on Enter; before, the form submitted the old selection while the input showed something else. `onInputValueChange` is called with the restored text. A long list is no longer a stop in the tab order, and keys pressed while composing Japanese, Chinese or Korean text are left to the input method.

  **What can look different:** an open popup is `position: fixed` and its `top`, `left` and `margin` are set inline, so CSS that moved it with those properties no longer does (its margin towards the trigger still sets the gap). A percentage width on a popup is now relative to the viewport; use `var(--prism-anchor-width)` for the trigger's width. `align="start"` and `"end"` follow the reading direction on right-to-left pages. A popup whose trigger is scrolled out of its container stays visible; it used to be clipped with it. A Popover or DropdownMenu clips what sticks out of it, such as an arrow, only while it is too tall for the screen and scrolls.

  Generated stylesheets no longer say "Do not edit": they are yours to edit, and the comment now says that `prism sync` overwrites them.

  New runtime API: `anchorPopup` in `@defied/prism-core`, and `useAnchor` and `useHydrated` in `@defied/prism-react` and `@defied/prism-vue`. `onDismiss` also accepts functions for `escape` and `outside`, and `trapFocus` an `opener`. `@defied/prism-core` now depends on `@floating-ui/dom`.

## 0.5.1

### Patch Changes

- 4435a3e: **The npm page links to the docs site.** The homepage of each of these packages is now https://prism.defied.dev instead of the GitHub README; the repository link still goes to GitHub. `@defied/prism-react-native` keeps the README until the site documents it.
- Updated dependencies [4435a3e]
  - @defied/prism-tokens@0.4.1

## 0.5.0

### Minor Changes

- a52b893: Switch is the first native-ready component (ADR-0001 phase 1):

  - **Core:** new `resolveRecipe(recipe, target, input)`, the pure resolver for native platforms. It applies a compiled native recipe for one element and returns plain values: dp lengths, `#rrggbbaa` colors from the active theme, inherited text (font size, line height ratio, color, system font), transitions and animations. Under reduced motion, duration tokens become 0ms, as `tokens.css` makes them on the web; literal durations (the Button spinner's 700ms) keep running on both. A boolean variant set to `false` selects no value, as the web writes no `data-` attribute for it. It throws on anything it can't resolve instead of rendering something different from the web. `ResolvedStyle.ownText` lists the text properties the element sets itself, so a runtime knows where inherited text motion stops. Also exported: the `NativeRecipe` / `ResolvedStyle` contract types, `NATIVE_STATES` and `TEXT_PROPERTIES` (what text inherits).
  - **Core:** removed the unused `StyleResolver`, `StyleContext`, `ComponentTokens` and `StyleEngine` placeholder types.
  - **CLI (Switch):** the checked look now reaches the track and thumb through root → slot rules instead of the `--prism-switch-on` / `--prism-switch-travel` custom properties with `color-mix()` and `calc()`. Computed styles are unchanged in every size, state and theme (measured in Chromium for vanilla CSS and Tailwind). If you overrode `--prism-switch-on` or `--prism-switch-travel`, style the track and thumb directly instead.
    - Vanilla CSS and CSS Modules emit them as `@scope (.prism-switch:is(…)) to (.prism-switch) { :where(:scope).prism-switch:is(…) .prism-switch-track { … } }`: the root's state stops at a nested instance of the same component, with the specificity of `.prism-switch:is(…) .prism-switch-track`, also after lightningcss lowers the CSS for older targets. A slot must stay outside nested instances' roots. `@scope` needs Chrome/Edge 118+, Safari 17.4+, Firefox 146+. CSS Modules: verified with lightningcss (Vite's `css.transformer: "lightningcss"`, Turbopack); check your postcss-modules version renames classes inside `@scope (…)`.
    - Tailwind: the root carries a `prism-switch` marker class (keep it if you edit the classes) and the track and thumb use arbitrary variants such as `[.prism-switch:is(…)_&:not(:where(…))]:`. They match like vanilla CSS, except for three alternating nested levels (open > closed > open), where the innermost slot isn't styled.
  - **CLI (Tailwind, every component):** classes from a variant's lookup table now carry its attribute, e.g. `data-[size=sm]:px-prism-2`, so they weigh what the vanilla `[data-size="sm"]` selector does and win or lose against state classes as vanilla CSS does. The rendered element already carries the attribute; custom templates must keep `data-<variant>` on every slot a variant styles.
  - **CLI (every component):** variant values must be letters, digits, `-` or `_` (all shipped components already are); others now fail at build instead of producing a selector the browser drops. Root → slot rules can't contain parts yet, and two of them setting one slot property with equal specificity are rejected (Tailwind can't order them as CSS does).

- 756cead: Entry points for React Native:

  - **Core:** the native resolver is also exported from a new `@defied/prism-core/styles` entry, which has no DOM code and no tailwind-merge, so native bundles don't pull in the root barrel.
  - **React:** new `@defied/prism-react/native` entry with `useMachine`, `useControllableState` and `useComposedRefs`. It is the DOM-free subset for React Native templates. `useMachine` now imports from `@defied/prism-core/machine` instead of the root barrel.

- cc0eb7f: **A recipe's `format` is the oldest reader that can compile it.** The CLI reads recipe formats 1 to 2. A recipe with a newer `format` is refused before anything else is checked, with the recipe, its format and the supported range named, and "Update @defied/prism-cli to install it." A `format` that isn't a whole number from 1 up (`0`, `1.5`, `"2"`) is refused as malformed. The unknown-key check stays as a second guard. Compound variants, when they land, will be format 3.

  **Recipe JSON Schema.** `@defied/prism-core/recipe.schema.json` (draft 2020-12) describes recipe formats 1 and 2: `name` and `base` required, no unknown top-level keys, `format` 1 or 2. It is generated from the style engine's recipe types and checked against every shipped recipe.

### Patch Changes

- cc0eb7f: Fixes from a cold start in a fresh `create-next-app` (Next 16, React 19, Tailwind 4, eslint-config-next).

  - **Generated React components pass the React Hooks lint rules** that Next's default ESLint setup runs (eslint-plugin-react-hooks 7, including the React Compiler rules `refs`, `immutability` and `set-state-in-effect`, and `exhaustive-deps`). Before, `npx eslint .` reported errors in Combobox, CommandPalette, DataTable, Dialog, Drawer, DropdownMenu, Header, Popover, Sidebar, Tabs and Tooltip. The components no longer read or write refs during render: callbacks read by effects are kept in refs updated after commit, the dialog's zoom origin is captured in a layout effect, and values derived from props are adjusted during render instead of in an effect. Behavior is unchanged. A CLI test now generates every React component in every CSS target and lints it with these rules.
  - **DataTable columns can come from a Server Component.** A column's `accessor` can now be a row property name (`accessor: "role"`, typed `keyof Row & string`) as well as a function, in React and Vue. Sorting, `cell`, `compare` and the Vue `#cell-<id>` slot get the property's value. Function accessors keep working. `cell` and `compare` are still functions, so columns that use them must be defined in a client component.
  - **`prism init` puts components next to your code.** The default components directory is `src/components/ui` when the project has a `src/` directory and `components/ui` when it doesn't (create-next-app's default layout). Before, it always used `src/components/ui`, creating a `src/` folder in projects without one. The "same setup without questions" command printed after an interactive init leaves out `--components-path` only when the path is the project's default.

- a59c727: **Tailwind: `className` overrides variant styles again.** Since variant classes became `data-[variant=…]:`-prefixed (so they weigh what vanilla CSS's selectors do), a consumer class such as `bg-red-500` or `px-0` no longer replaced what a variant sets: both classes stayed, and the variant's won. `slotClass` now drops a variant's class when a consumer class sets the same property, as it did before. State classes (`hover:`, `disabled:` and the like) are kept, as with any Tailwind class.

  **`prism add` refuses recipes it can't fully read.** A recipe with a top-level key or a block key this version doesn't know, such as a construct from a newer recipe format, is refused with the key named, instead of being installed without those styles. Update `@defied/prism-cli` to install it. `add` now also reads and compiles every component it would write, dependencies included, before writing any file, and reports every failure at once.

- cc0eb7f: **Plain-http registries are refused.** `prism add` and `prism sync` refuse an `http://` registry (from `--registry` or prism.json's `registryPath`) unless its host is loopback (`localhost`, `127.0.0.0/8`, `[::1]`) or `--allow-insecure-registry` is passed: fetched templates are written into the project as code, and plain http lets anyone on the network change them. The check runs before anything is fetched. Any location with a scheme is now parsed as a URL: `HTTP://…` is no longer treated as a local path, schemes other than http(s) (`file:`, `ftp:`, `javascript:`…) are refused, and so are malformed URLs. Lookalike hosts (`localhost.evil.com`, `127.0.0.1.nip.io`, `localhost@evil.com`, `[::ffff:127.0.0.1]`) count as remote.

  **Registry transport is hardened.** Redirects are no longer followed blindly: each hop is checked against the same policy, a plain-http redirect may only stay on the registry's own origin (another host must be https://), more than 5 redirects or a redirect without a Location is an error, and the auth token is sent to the registry's origin only. A registry URL carrying credentials (`https://user:token@…`) is refused, and no message ever prints a URL's credentials, query or fragment. Registry text that reaches the terminal (error bodies, manifest names, React Native portability details) has escape sequences and control characters stripped and is truncated, so a registry can't rewrite your terminal or fake output. The timeout now covers the whole request, body included, and responses over 5 MB are refused. A manifest's template `source` must be a relative path inside the component's directory, component names (from the command line, prism.json's `components`, or dependencies) must be lowercase letters, digits and dashes, and a registry on a network share (`\\host\share`, `//host/share`) is refused unless `--allow-insecure-registry`, since reading it connects to that host and can send it your Windows credentials.

  **Manifest runtime ranges match the workspace.** Every component manifest named its Prism packages at `^0.1.0` (and React Native's `@defied/prism-react` at `^0.4.0`). `build:registry` now derives them from the workspace package versions (`^<version>`, the range `prism init` installs), and `check:registry` fails when they drift.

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
