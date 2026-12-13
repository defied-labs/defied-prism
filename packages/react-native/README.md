# @defied/prism-react-native

The React Native runtime for Prism components (ADR-0001). Experimental: Switch and Button have React Native templates.

```sh
npx @defied/prism-cli init --framework react-native
npm install @defied/prism-tokens @defied/prism-react-native @defied/prism-react @defied/prism-core
npx prism add switch button
```

Templates name slots and pass states. The runtime does the rest:

- resolves each slot through the shared resolver (`@defied/prism-core/styles`)
- maps the result to RN styles
- runs transitions and keyframe animations
- carries text inheritance

No design value lives in a template.

```tsx
<PrismProvider theme="light">
  <App />
</PrismProvider>
```

```tsx
const { states, handlers } = useInteraction({ disabled });
const root = checked ? new Set([...states, "checked"]) : states;

<RecipeScope recipe={switchRecipe} variants={{ size }} root={root}>
  <Slot name="root" pressable role="switch" onPress={toggle} {...handlers}>
    <Slot name="track">
      <Slot name="thumb" />
    </Slot>
    {label}
  </Slot>
</RecipeScope>;
```

## What the runtime owns

| Concern | Behaviour |
|---|---|
| Focus visuals (A1) | A pressable slot whose recipe styles `_focusVisible` gets `enableFocusRing={false}`, so RN Windows draws only the recipe's ring. |
| `focusVisible` (A2) | Decided by a modality reducer, not by timing. Focus without a pointer press shows the ring. A pointer press hides it. A key press shows it again. Keyboard activation isn't mistaken for a pointer. |
| Capabilities (A3) | `boxShadow` is dropped on Windows (drawn square there). Text-property transitions run (see Text). Each drop is reported once per recipe, slot and property through `onReducedEffect` (default: `console.warn`). Override with `capabilities`; unknown keys or values throw. |
| Transitions (A4) | Built-in `Animated`, no Reanimated. Interrupted transitions restart from the value on screen. A transform to or from `none` runs against identity, as in CSS. `animate={false}` and reduced motion snap. |
| Keyframe animations | Played from the token registry on built-in `Animated`. On Android and iOS they use the native driver on slots whose recipe never transitions a box property in any state (a value made native takes its whole style node with it, and deciding from the recipe keeps a hover from switching drivers). Every endless run, alternating ones included, is one native loop over a time track, so a spinner keeps turning while JS is busy (only a delay's end goes through a JS timer); the timeline's offset is a second value, so a restart resumes where the timeline is. One native iteration spans about 10 s of periods, because Android repeats a frame at each iteration's seam. Timelines run on a monotonic clock. Windows, macOS and react-native-web use the JS driver. The timing function is baked into sampled interpolation points (within 0.5% of the curve), because the native driver ignores interpolation easing. Each animation has its own timeline from the moment it applies: delay, direction, iterations, fill mode and the timing function per segment work as in CSS, and a run interrupted by a state change resumes where its timeline is. Only animations in effect write to the style; the last one wins per property, and transitions run untouched otherwise. Frames are planned against the slot's settled style. What can't be interpolated (a transform function that differs between frames, a `%` translation) is reported through `onReducedEffect` with the reason, and the slot keeps its own value. Reduced motion zeroes duration tokens only, as `tokens.css` does: a literal duration such as the Button spinner's keeps running. |
| Web attributes | `dataSet` on a slot renders `data-*` on react-native-web and is ignored on React Native. Templates publish the web's `data-state` / `data-slot` with it. Slots also publish the web's data attributes as the web templates write them: every slot carries the variant attributes (`data-variant`, `data-size`, `data-full-width` only when true), and a part carries only `data-part`. The variant wins over a template's own `dataSet`, as on the web. |
| Inline boxes (A5) | `inline-flex` / `inline-block` become `flex`. Inside a flex slot they are plain flex items, as on the web. In block flow (a block slot, or directly under the provider) they shrink: `alignSelf` comes from the inherited `textAlign` (`center` → `center`, `right` → `flex-end`, otherwise `flex-start`). |
| Text (A6) | Strings inside slots, including inside fragments, are wrapped in `PrismText`, which inherits the nearest slot's resolved text. Never render a raw `<Text>` in a template. Text transitions (color, font size, letter spacing) animate into `PrismText` as CSS inheritance does: a child slot that doesn't set the property follows the parent's animation, and one that sets it doesn't. Line height is inherited as a ratio, so each slot's follows its own font size. A nested `PrismProvider` starts fresh. Weight, family and a line-height ratio can't animate and are reported. |
| Resolve cache (V8) | Equal inputs share one style object. The cache is LRU-bounded (1000 entries by default). Pass `cache={createResolveCache()}` to share it across providers or read `stats`. Pass a stable `tokens` object: a new one per render makes every slot re-resolve. |

## Known gaps

- Transform lists of different lengths, and `%` or `auto` lengths, snap instead of animating.
- focus-visible is tracked per element. Programmatic focus right after a click elsewhere shows the ring, where browsers wouldn't.
- An inline box inside text (inline content mixed with strings) has no lowering yet; this is the ADR D1 open item. Code is affected: on the web its padding and border sit inline in the line of text; a nested RN `Text` drops vertical padding and borders.
- "ready" means the resolved values match the browser's, not that layout does. React Native templates still have to deliver what the following components rely on (checked on a device, not by the parity tests):
  - **Text:** `truncate` resolves to `overflow: hidden` only; ellipsis and a single line come from `numberOfLines={1}` in the template. On the web, `<Text as="span" truncate>` shows no ellipsis (an inline element); on native it would truncate.
  - **RadioGroup:** the indicator is centered by `position: absolute`, `inset: 0` and auto margins. Yoga has not always centered absolute children with auto margins as CSS does.
  - **EmptyState:** auto margins center an item on the web but stop it from stretching in Yoga.
  - **Input, Textarea:** the web sizes them intrinsically (`size`, `rows`); a `TextInput` stretches. Chromium shows the focus ring after a mouse focus on text inputs, so the template must feed `focusVisible` on every focus.
  - **Field:** the legend sits outside the fieldset's flex content on the web, so only its bottom margin separates it from the first field; a native group would add its gap too.
  - **Avatar:** the image is hidden while it loads; the template must keep the `Image` mounted (at zero opacity, say), or it never loads.
  - **Pagination:** a disabled previous or next `<button>` shows the hover fill under the pointer (`_hoverAny` outranks `_disabled`), on the web and natively alike. This is a recipe bug, not fixed here. The parity test renders pagination's own classes only: the template's pages and arrows are Button and IconButton, whose recipes apply to the same elements, and how the two recipes combine natively is the template's work, untested. The link slot's disabled rules never apply (pages are never disabled).
- CSS Modules output is checked against its goldens, not measured in a browser as vanilla CSS and Tailwind are; it shares vanilla CSS's compiler, with local class names.
- Values relative to an animating text property don't follow it: a child's `em` font size or letter spacing, and `currentColor` (a spinner border, say) snap to the end value while the parent's font size or color animates. On the web they follow.
- On the native driver, a finite run of several iterations passes through JS between iterations: one frame at each boundary, longer while JS is busy. Endless runs and single iterations don't.
- On Android the native clock drifts from the timeline by up to a frame per native iteration (about 10 s), so an endless run restarted after minutes can jump a few degrees. On Fabric, a restart can show one stale frame.

## App setup

- **Versions (A7):** the peer range is `react-native >=0.85`, because RN Windows pins 0.85. Keep one copy of React in the bundle; a second copy breaks hooks.
- **Metro (A8):** on Windows, Metro's fallback watcher crashes on Gradle's `android/app/.cxx` output. Block native build output in `metro.config.js`:

  ```js
  resolver: {
    blockList: [
      new RegExp(`${path.resolve(__dirname, "windows").replace(/[/\\]/g, "/")}.*`),
      new RegExp(`${path.resolve(__dirname, "android").replace(/[/\\]/g, "[/\\\\]")}.*`),
      /.*\.ProjectImports\.zip/,
    ],
  },
  ```

- **Metro, custom `resolveRequest`:** for RN Windows and macOS, the React Native CLI puts the `react-native` → `react-native-windows` / `react-native-macos` redirect in the default config's `resolveRequest`. A custom `resolveRequest` that replaces it makes Metro bundle stock `react-native` for those platforms, and the build fails. Call the default one instead:

  ```js
  const defaultConfig = getDefaultConfig(__dirname);
  const upstream = defaultConfig.resolver.resolveRequest;
  // in your resolveRequest(context, moduleName, platform):
  return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
  ```

## Tests

The tests run through react-native-web in jsdom, on the real `Animated` (`NODE_ENV` is set to `development`, because react-native-web swaps in an instant mock under `test`).

`test/import-graph.test.ts` walks everything Metro would bundle and fails on any DOM module, Node builtin or the core root barrel.

`test/switch-template.test.tsx` generates Switch with the CLI's own pipeline (`regenerateComponent`), so it type-checks and renders exactly what `prism add` writes.

These tests don't cover device behaviour: the Windows focus rect, shadow rendering, real key events, and the native driver's side of keyframes. `test/keyframes-android.test.tsx` runs the native path with the platform set to Android through react-native-web's JS fallback, which plays a native loop once; that the loop repeats off the JS thread is checked on devices.
