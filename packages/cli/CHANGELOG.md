# @defied/prism-cli

## 0.5.0

### Minor Changes

- 3eabb00: React Native support (experimental):

  - **CLI:** new `react-native` framework.
    - `prism init --framework react-native` writes a `prism.json` with no `styling`, and `init` also picks the framework when the project's `package.json` has `react-native`.
    - `prism add` and `prism sync` inject the component's compiled native recipe.
    - Components whose recipe isn't portable are refused, with the declarations that block them, as are components without a React Native template. `add`, `sync` and `init` check every component they would write, dependencies included, before writing anything, and report every refusal at once.
    - Portable components with no web/native parity test install with a warning.
    - `--style` and `--primary` are web only and are rejected for React Native. `prism theme` refuses in a React Native project.
    - `prism.json` is now validated when it's read: framework, styling, components path, registry path and the components list. `init` rejects an empty `--components-path`.
  - **Registry:** Switch and Button ship React Native templates, both native "ready" (a parity test checks them against the browser).
    - Button runs the web Button's machine (`buttonMachineDefinition` through `useMachine`) and publishes its status as `data-state`, as on the web. It has `variant`, `size`, `fullWidth`, `loading` and `disabled`, plus `ButtonIcon` at 1em. There is no `asChild`: wrap the Button instead.
    - A loading Button keeps focus, ignores presses and long presses, and screen readers announce it as disabled and busy. react-native-web can't announce it as disabled without removing it from the tab order, so there it is only busy.
  - **`@defied/prism-react-native`:** first release. It renders the components `prism add` generates, with tokens, themes, interaction states and motion.
    - Keyframe animations run from the token registry on the built-in Animated API. Each animation keeps its own timeline from the moment it applies, with the delay, direction, iterations, fill mode and timing function applied as CSS does.
      - On Android and iOS they run on the native driver on slots whose recipe never transitions a box property, in any state, so a hover can't switch drivers mid-animation. Every endless run, alternating ones included, is one native loop from its first frame, so a spinner keeps turning while JS is busy. Timelines run on a monotonic clock, so a wall-clock change can't stall or skip them. Windows, macOS and react-native-web use the JS driver.
      - The timing function is baked into the interpolation as sampled points, within 0.5% of the curve, because the native driver ignores Animated's interpolation easing. Both drivers paint the same curve.
      - Only an animation in effect writes to the style, so transitions run untouched before a delay or after a fill-none end. Among several animations, the last one in effect wins per property, as in CSS.
      - A run interrupted by a state change resumes where its timeline is.
      - Anything Animated can't interpolate (a transform needing matrix interpolation) is reported through `onReducedEffect` with the reason, not dropped silently.
      - Runs don't hold `InteractionManager`, so react-native-web lists keep rendering beside a spinner.
    - Text transitions run: a slot's color, font size and letter spacing animate into its text with CSS inheritance. A child slot that doesn't set the property follows the animation, and one that sets it doesn't. Line height is inherited as a ratio, so every slot's line height follows its own font size. A nested `PrismProvider` starts fresh. The `textTransition` reduced effect every app used to get is gone. A transition React Native can't animate (weight, family, a line-height ratio, in a hand-built recipe) is reported.
    - `Slot` takes `dataSet`, rendered as `data-*` attributes on react-native-web and ignored on React Native. Slots also publish the web's data attributes as the web templates write them: every slot carries the variant attributes (`data-variant`, `data-size`, `data-full-width` when true), and a part carries only `data-part`. As on the web, the variant wins over a template's own `dataSet`.
    - Switch is verified on Android and React Native Windows, Button on Android. iOS and macOS are untested.

### Patch Changes

- f003658: Button's recipe moved to format 2, so the same data drives React Native. On the web, computed styles are unchanged in every variant, size, state and theme (measured in Chromium for vanilla CSS and Tailwind) except one:

  - The root's `transition` no longer lists `box-shadow`. Button sets no box-shadow, so that entry animated nothing. If you added a shadow to Button and relied on it transitioning, add `box-shadow` to the transition yourself.
  - The spinner's open ring is written as per-side `border-*-color` declarations instead of the `border-color` shorthand, and its animation duration as `700ms`. They compute to the same values.

  Also fixed in the React template: when `loading` or `disabled` turned off, `data-state` kept saying `"loading"` / `"disabled"` for one commit, long enough for the browser to paint the loading look on a finished button. It now says `"idle"` in the same commit.

- cc0eb7f: Fixes from a cold start in a fresh `create-next-app` (Next 16, React 19, Tailwind 4, eslint-config-next).

  - **Generated React components pass the React Hooks lint rules** that Next's default ESLint setup runs (eslint-plugin-react-hooks 7, including the React Compiler rules `refs`, `immutability` and `set-state-in-effect`, and `exhaustive-deps`). Before, `npx eslint .` reported errors in Combobox, CommandPalette, DataTable, Dialog, Drawer, DropdownMenu, Header, Popover, Sidebar, Tabs and Tooltip. The components no longer read or write refs during render: callbacks read by effects are kept in refs updated after commit, the dialog's zoom origin is captured in a layout effect, and values derived from props are adjusted during render instead of in an effect. Behavior is unchanged. A CLI test now generates every React component in every CSS target and lints it with these rules.
  - **DataTable columns can come from a Server Component.** A column's `accessor` can now be a row property name (`accessor: "role"`, typed `keyof Row & string`) as well as a function, in React and Vue. Sorting, `cell`, `compare` and the Vue `#cell-<id>` slot get the property's value. Function accessors keep working. `cell` and `compare` are still functions, so columns that use them must be defined in a client component.
  - **`prism init` puts components next to your code.** The default components directory is `src/components/ui` when the project has a `src/` directory and `components/ui` when it doesn't (create-next-app's default layout). Before, it always used `src/components/ui`, creating a `src/` folder in projects without one. The "same setup without questions" command printed after an interactive init leaves out `--components-path` only when the path is the project's default.

- a59c727: **Tailwind: `className` overrides variant styles again.** Since variant classes became `data-[variant=…]:`-prefixed (so they weigh what vanilla CSS's selectors do), a consumer class such as `bg-red-500` or `px-0` no longer replaced what a variant sets: both classes stayed, and the variant's won. `slotClass` now drops a variant's class when a consumer class sets the same property, as it did before. State classes (`hover:`, `disabled:` and the like) are kept, as with any Tailwind class.

  **`prism add` refuses recipes it can't fully read.** A recipe with a top-level key or a block key this version doesn't know, such as a construct from a newer recipe format, is refused with the key named, instead of being installed without those styles. Update `@defied/prism-cli` to install it. `add` now also reads and compiles every component it would write, dependencies included, before writing any file, and reports every failure at once.

- a52b893: Switch is the first native-ready component (ADR-0001 phase 1):

  - **Core:** new `resolveRecipe(recipe, target, input)`, the pure resolver for native platforms. It applies a compiled native recipe for one element and returns plain values: dp lengths, `#rrggbbaa` colors from the active theme, inherited text (font size, line height ratio, color, system font), transitions and animations. Under reduced motion, duration tokens become 0ms, as `tokens.css` makes them on the web; literal durations (the Button spinner's 700ms) keep running on both. A boolean variant set to `false` selects no value, as the web writes no `data-` attribute for it. It throws on anything it can't resolve instead of rendering something different from the web. `ResolvedStyle.ownText` lists the text properties the element sets itself, so a runtime knows where inherited text motion stops. Also exported: the `NativeRecipe` / `ResolvedStyle` contract types, `NATIVE_STATES` and `TEXT_PROPERTIES` (what text inherits).
  - **Core:** removed the unused `StyleResolver`, `StyleContext`, `ComponentTokens` and `StyleEngine` placeholder types.
  - **CLI (Switch):** the checked look now reaches the track and thumb through root → slot rules instead of the `--prism-switch-on` / `--prism-switch-travel` custom properties with `color-mix()` and `calc()`. Computed styles are unchanged in every size, state and theme (measured in Chromium for vanilla CSS and Tailwind). If you overrode `--prism-switch-on` or `--prism-switch-travel`, style the track and thumb directly instead.
    - Vanilla CSS and CSS Modules emit them as `@scope (.prism-switch:is(…)) to (.prism-switch) { :where(:scope).prism-switch:is(…) .prism-switch-track { … } }`: the root's state stops at a nested instance of the same component, with the specificity of `.prism-switch:is(…) .prism-switch-track`, also after lightningcss lowers the CSS for older targets. A slot must stay outside nested instances' roots. `@scope` needs Chrome/Edge 118+, Safari 17.4+, Firefox 146+. CSS Modules: verified with lightningcss (Vite's `css.transformer: "lightningcss"`, Turbopack); check your postcss-modules version renames classes inside `@scope (…)`.
    - Tailwind: the root carries a `prism-switch` marker class (keep it if you edit the classes) and the track and thumb use arbitrary variants such as `[.prism-switch:is(…)_&:not(:where(…))]:`. They match like vanilla CSS, except for three alternating nested levels (open > closed > open), where the innermost slot isn't styled.
  - **CLI (Tailwind, every component):** classes from a variant's lookup table now carry its attribute, e.g. `data-[size=sm]:px-prism-2`, so they weigh what the vanilla `[data-size="sm"]` selector does and win or lose against state classes as vanilla CSS does. The rendered element already carries the attribute; custom templates must keep `data-<variant>` on every slot a variant styles.
  - **CLI (every component):** variant values must be letters, digits, `-` or `_` (all shipped components already are); others now fail at build instead of producing a selector the browser drops. Root → slot rules can't contain parts yet, and two of them setting one slot property with equal specificity are rejected (Tailwind can't order them as CSS does).

- 9e7e3f1: 21 components are now native-ready (ADR-0001 phase 2). Code, Heading, Label, Text, Avatar, Breadcrumb, IconButton, Input, Pagination, RadioGroup and Textarea moved to recipe format 2, so the same data drives React Native. They join Box, Button, Container, Divider, EmptyState, Field, Form, Inline, Stack and Switch. Each has a parity test: the native resolver matches the browser's computed values in every combination, vanilla CSS and Tailwind.

  On the web, computed styles are unchanged in every variant, size, state and theme, measured in Chromium against the format-1 recipes. The exceptions:

  - **Tailwind, RadioGroup:** a checked and invalid radio now shows the danger border, as vanilla CSS always did. Before, Tailwind kept the primary border, because it orders `aria-invalid:` before the arbitrary `[&:is(:checked,…)]:` variant.
  - **Tailwind, Pagination with `getHref`:** the current page under the pointer now shows the hover fill, as vanilla CSS always did. Before, Tailwind kept the current page's fill. Without `getHref` (pages as buttons), Button's own hover already won, so nothing changes there.
  - **Pagination:** previous and next no longer carry `aria-current` styles. Pagination never sets `aria-current` on them, so those rules never matched.
  - **IconButton:** the root's `transition` no longer lists `box-shadow` (React Native can't animate shadows). IconButton sets no box-shadow itself, but a shadow you add through `className` (`hover:shadow-md`, say) now changes instantly instead of fading; add a `transition` of your own to keep it. Pagination's previous and next buttons render through IconButton.
  - **Tailwind, IconButton, Input, Switch, Textarea:** the control now sets its font weight to `weight.regular`. In vanilla CSS it already had the browser's 400 for form controls; with Tailwind (whose preflight makes controls inherit fonts) it took its parent's weight, so inside bold or light text it now stays regular, and an Input or Textarea sized by `size`/`rows` can change width slightly. Native always matched vanilla CSS: a `TextInput` doesn't inherit text styles.
  - Web-only declarations (cursors, `appearance`, `user-select`, font resets) print at the end of their rule, so the generated CSS changes order; it computes to the same values. The spinner's `border-color` became per-side longhands and `0.7s` became `700ms`, with the same computed values.

  Build: a recipe whose state rules are equally specific, can apply together and set one property to different values is now rejected when vanilla CSS and Tailwind would pick different winners. A shorthand and its longhand count as one property (`borderColor` and `borderTopColor`), as do a logical side and its physical one (`paddingInline` and `paddingLeft`). The error names both rules and the fix: a combined rule such as `"_current": { "_hoverAny": { … } }`. This applies to your own recipes too.

- cc0eb7f: **A recipe's `format` is the oldest reader that can compile it.** The CLI reads recipe formats 1 to 2. A recipe with a newer `format` is refused before anything else is checked, with the recipe, its format and the supported range named, and "Update @defied/prism-cli to install it." A `format` that isn't a whole number from 1 up (`0`, `1.5`, `"2"`) is refused as malformed. The unknown-key check stays as a second guard. Compound variants, when they land, will be format 3.

  **Recipe JSON Schema.** `@defied/prism-core/recipe.schema.json` (draft 2020-12) describes recipe formats 1 and 2: `name` and `base` required, no unknown top-level keys, `format` 1 or 2. It is generated from the style engine's recipe types and checked against every shipped recipe.

- cc0eb7f: **Plain-http registries are refused.** `prism add` and `prism sync` refuse an `http://` registry (from `--registry` or prism.json's `registryPath`) unless its host is loopback (`localhost`, `127.0.0.0/8`, `[::1]`) or `--allow-insecure-registry` is passed: fetched templates are written into the project as code, and plain http lets anyone on the network change them. The check runs before anything is fetched. Any location with a scheme is now parsed as a URL: `HTTP://…` is no longer treated as a local path, schemes other than http(s) (`file:`, `ftp:`, `javascript:`…) are refused, and so are malformed URLs. Lookalike hosts (`localhost.evil.com`, `127.0.0.1.nip.io`, `localhost@evil.com`, `[::ffff:127.0.0.1]`) count as remote.

  **Registry transport is hardened.** Redirects are no longer followed blindly: each hop is checked against the same policy, a plain-http redirect may only stay on the registry's own origin (another host must be https://), more than 5 redirects or a redirect without a Location is an error, and the auth token is sent to the registry's origin only. A registry URL carrying credentials (`https://user:token@…`) is refused, and no message ever prints a URL's credentials, query or fragment. Registry text that reaches the terminal (error bodies, manifest names, React Native portability details) has escape sequences and control characters stripped and is truncated, so a registry can't rewrite your terminal or fake output. The timeout now covers the whole request, body included, and responses over 5 MB are refused. A manifest's template `source` must be a relative path inside the component's directory, component names (from the command line, prism.json's `components`, or dependencies) must be lowercase letters, digits and dashes, and a registry on a network share (`\\host\share`, `//host/share`) is refused unless `--allow-insecure-registry`, since reading it connects to that host and can send it your Windows credentials.

  **Manifest runtime ranges match the workspace.** Every component manifest named its Prism packages at `^0.1.0` (and React Native's `@defied/prism-react` at `^0.4.0`). `build:registry` now derives them from the workspace package versions (`^<version>`, the range `prism init` installs), and `check:registry` fails when they drift.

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

- 10c94d3: Changed Prism primary color to match Defied Branding

### Patch Changes

- 3062317: \[+] Added admin sidebar component

  \[\*] Animations improvements

- 3062317: Runtime package versions:

  - `prism init` installs `@defied/prism-tokens`, `@defied/prism-core` and `@defied/prism-react` / `@defied/prism-vue` at `^<version the templates were built against>` instead of whatever `latest` is, so templates never land next to a runtime release that lacks their imports or tokens.
  - `prism add` and `prism sync` warn when installed runtime packages are older than the generated components need, with the install command to fix it.

- 3062317: \[\*] `asChild` works with children passed from a React Server Component (e.g. a Next.js `<Link>` written in a server component and passed into `Button`, `Link`, `SidebarLink` or `HeaderLink`). React can hand those over as a lazy reference rather than an element: `Button` and `Link` crashed in `Children.only`, `Slot` (Breadcrumb, Dialog, Drawer, Popover, Dropdown Menu, Tooltip triggers, HeaderBrand, VisuallyHidden) rendered nothing, and `SidebarLink` / `HeaderLink` nested the child link inside their own `<a>`. A still-loading reference suspends like it would anywhere else.

  \[+] Added `resolveSlotChild` to `@defied/prism-react`: unwraps a lazy child into its element; `Slot` uses it. Regenerated React components need this release of `@defied/prism-react`.

- 3062317: `prism theme` / `prism init --primary` theme files no longer depend on which tokens.css version is installed:

  \[_] The colors you set and everything derived from them (primary-fg/hover/active, primary-subtle, primary-subtle-fg, primary-border, ring, link, link-hover) are always written, even when they equal the CLI's bundled defaults. Before, `--dark-primary #1db6a5` matched the new teal defaults and wrote empty dark sections, and `primary-fg` was dropped, so apps on an older tokens.css lost the teal in dark mode
  \[_] Sections with no colors are left out instead of written as empty blocks
  \[+] Added `themedTokens(overrides)` to @defied/prism-tokens: the tokens a theme sets from its overrides
  \[+] Added theme-command integration tests covering --primary, --dark-primary and both together

## 0.2.1

### Patch Changes

- Registry composition: pagination, data-table, combobox, command-palette and field now build on button, icon-button, checkbox, table, input, dialog and label. Primitives keep a caller's data-slot/data-state. Dialog gains overlayProps and unstyled. Tabs size to the largest panel and slide between panels; command palette and tooltip pop out of their trigger; radio indicator fades in. `prism add` notes when it keeps an installed dependency.

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component
