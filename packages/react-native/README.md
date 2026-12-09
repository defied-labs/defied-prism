# @defied/prism-react-native

The React Native runtime for Prism components (ADR-0001). It is private while gate 1 (Switch) runs.

Templates name slots and pass states. The runtime does the rest:

- resolves each slot through the shared resolver (`@defied/prism-core/styles`)
- maps the result to RN styles
- runs transitions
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
| Capabilities (A3) | `boxShadow` is dropped on Windows (drawn square there). Keyframe animations and text-property transitions are dropped everywhere until drivers exist (motion is optional, D4). Each drop is reported once per recipe, slot and property through `onReducedEffect` (default: `console.warn`). Override with `capabilities`; unknown keys or values throw. |
| Transitions (A4) | Built-in `Animated`, no Reanimated. Interrupted transitions restart from the value on screen. A transform to or from `none` runs against identity, as in CSS. `animate={false}` and reduced motion snap. |
| Inline boxes (A5) | `inline-flex` / `inline-block` become `flex`. Inside a flex slot they are plain flex items, as on the web. In block flow (a block slot, or directly under the provider) they shrink: `alignSelf` comes from the inherited `textAlign` (`center` → `center`, `right` → `flex-end`, otherwise `flex-start`). |
| Text (A6) | Strings inside slots, including inside fragments, are wrapped in `PrismText`, which inherits the nearest slot's resolved text. Never render a raw `<Text>` in a template. |
| Resolve cache (V8) | Equal inputs share one style object. The cache is LRU-bounded (1000 entries by default). Pass `cache={createResolveCache()}` to share it across providers or read `stats`. Pass a stable `tokens` object: a new one per render makes every slot re-resolve. |

## Known gaps

- Transform lists of different lengths, and `%` or `auto` lengths, snap instead of animating.
- focus-visible is tracked per element. Programmatic focus right after a click elsewhere shows the ring, where browsers wouldn't.
- An inline box inside text (inline content mixed with strings) has no lowering yet; this is the ADR D1 open item.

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

## Tests

The tests run through react-native-web in jsdom, on the real `Animated` (`NODE_ENV` is set to `development`, because react-native-web swaps in an instant mock under `test`).

`test/import-graph.test.ts` walks everything Metro would bundle and fails on any DOM module, Node builtin or the core root barrel.

These tests don't cover device behaviour: the Windows focus rect, shadow rendering and real key events. Those are checked on devices.
