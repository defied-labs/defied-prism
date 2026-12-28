# @defied/prism-cli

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

### Patch Changes

- ffee0e7: **`prism sync --style` removes the stylesheets of the styling you switch away from.** Switching from `css-modules` to `css` left `Button.module.css` next to the new `Button.css`, and switching to `tailwind` left either one behind. Sync now deletes the stylesheets the previous styling generated for each component it regenerates, and lists them. Stylesheets you edited are deleted too, as sync already overwrites edited components. Your own stylesheets stay.

  **`prism.json` switches to the new styling once every component has synced.** It used to switch first, so after a failure a rerun couldn't tell which styling to clean up. Now, if a component fails, `prism.json` keeps the previous styling and sync tells you to run the same command again, which finishes the switch and the cleanup.

## 0.5.1

### Patch Changes

- 4435a3e: **The npm page links to the docs site.** The homepage of each of these packages is now https://prism.defied.dev instead of the GitHub README; the repository link still goes to GitHub. `@defied/prism-react-native` keeps the README until the site documents it.
- 4435a3e: **A long toast action label no longer hides the text or the close button.** The text, the action and the close button shared one row, and only the text could shrink, so on a narrow screen a label such as "Benachrichtigungen anzeigen" squeezed the title and description to 0px wide, and a longer one pushed the close button past the toast's edge, where it was clipped and couldn't be clicked.

  - The action now moves below the text when the text would otherwise get narrower than 8rem. With a short label, or on a wider screen, the layout is unchanged: action and close sit beside the text, at the same positions as before.
  - The close button is pinned to the toast's top-end corner, where it already sat, so nothing can push it out. The toast keeps room for it on every row, and a toast is at least as tall as the button.
  - A label longer than the row wraps onto more lines, making the button taller, instead of widening the toast. A single word wider than the button (very large text on a narrow screen) breaks as a last resort. Short labels look as before.
  - Keyboard order is unchanged: the action, then the close button, even when the action sits below the text and the close button above it.

  The close button's position and the action's wrapping are set per `position` variant, so they outweigh IconButton's `position: relative` and Button's `white-space: nowrap` whatever order the stylesheets load in. If you replaced the close button with a larger one, widen the toast's `padding-inline-end` to match.

  Run `prism sync` to regenerate an installed Toast with this change.

- 2d48326: **Toast handles long content.**

  - **A toast is never taller than the screen.** The toaster is fixed, so it can't scroll: with very large text, a long description made a toast taller than the screen and pushed its top, close button included, off it. The text and the action now sit in a new `toast-body` element, at most the screen's height less the toaster's margins and the toast's padding, which scrolls when its contents are taller. The close button and the progress bar stay outside it, so they stay in place while the text scrolls. Ordinary toasts are unchanged. If you style the toast's row layout (its `display`, `gap` or `flex-wrap`), move that to `[data-slot="toast-body"]`.
  - **A long word breaks.** A URL, an ID or a file path in a title or description wraps inside the toast instead of running under the action and close buttons.
  - **Even margins next to a classic scrollbar.** The toaster's maximum width came from `100vw`, which includes a Windows or Linux scrollbar, so a toast sat 1px from one edge and 16px from the other. It now uses the width the page actually has.

  **Vue: the toast's and the alert's close icons draw as in React.** Their templates wrote `strokeWidth` and `strokeLinecap`, React's names, which Vue passes through as-is and SVG ignores, so the icon drew a thinner, square-capped cross. They now use `stroke-width` and `stroke-linecap`.

  Run `prism sync` to regenerate installed components with these changes.

- 4435a3e: **Toast fits narrow viewports.** On a 320px-wide screen a toast spanned x = 16–368px: 48px off-screen, with its close button out of reach, and the toaster is fixed so the page couldn't be scrolled to it. Each toast's item is a grid whose implicit column grew to the toast's 22rem, so the toast's `max-width: 100%` resolved against that column instead of the viewport-capped toaster. The item now sets `grid-template-columns: minmax(0, 1fr)`. On a left-to-right page at 320px, a toast spans 16–304px in every position (the `*-center` positions included); at 375px it keeps 16px each side, and on wider screens it is 352px as before. The exit collapse (`grid-template-rows` 1fr → 0fr) is unchanged.

  **Vanilla CSS and CSS Modules: the toast is 352px, as in Tailwind.** The toast slot now sets `box-sizing: border-box`. Without a page-wide reset (Prism ships none, and Tailwind's preflight provides one) its padding and border were added to the 22rem: 386px wide on desktop, and still off-screen at 320px even with the column fix. If you relied on the 386px width, set `width` on the toast yourself.

  Run `prism sync` to regenerate an installed Toast with these changes.

- 4435a3e: **Toast works on right-to-left pages.**

  - **`top-center` and `bottom-center` stay on screen.** The toaster was centered with `inset-inline-start: 50%` and `translateX(-50%)`. On a right-to-left page the inset becomes `right: 50%`, but the translate still moves left, so the toaster sat off the left edge: at 320px a toast spanned x = -272–16px with its close button out of reach, and at 1280px it sat at 112–464px instead of the middle. The center positions now set `left: 50%` (physical, like the translate), so they are centered in either direction: 16–304px at 320px and 464–816px at 1280px. A margin you set on the Toaster still moves it, as before.
  - **Start and end toasts slide in from, and out to, their own edge.** The slide is a physical translate, so on a right-to-left page a `*-start` toast (on the right) slid in from the middle of the screen, and a `*-end` toast likewise. The slide now reverses under a `dir="rtl"` attribute, on the page or any ancestor of the toaster, in development and in production builds alike.

  Run `prism sync` to regenerate an installed Toast with these changes.

  Recipes can use the new `_rtl` state for the physical values logical properties can't express, such as a translate. It matches `[dir="rtl"]` on the element or an ancestor (`:is([dir="rtl"], [dir="rtl"] *)`; in Tailwind `[&:is([dir=rtl],[dir=rtl]_*)]:`, weighing what the vanilla rule weighs). It deliberately isn't `:dir(rtl)`: production builds targeting browsers before `:dir()` (Vite's defaults) rewrite that as a list of `:lang()`, so it would follow the page's language instead of its direction. In return, it counts a `dir="ltr"` element inside a right-to-left page as right-to-left (any `dir="rtl"` ancestor matches), and it doesn't see `dir="auto"` or a direction set only in CSS. It's web-only for now: native reports it as a web-only state.

  An unknown state in a recipe now also says "Update @defied/prism-cli, or use a recipe written for this version", since it may come from a newer recipe rather than a typo.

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
