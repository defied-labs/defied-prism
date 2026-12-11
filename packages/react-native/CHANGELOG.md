# @defied/prism-react-native

## 0.1.0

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
    - Keyframe animations run from the token registry on the built-in Animated API, on the JS thread. Each animation keeps its own timeline from the moment it applies, with the delay, direction, iterations, fill mode and timing function applied as CSS does.
      - Only an animation in effect writes to the style, so transitions run untouched before a delay or after a fill-none end. Among several animations, the last one in effect wins per property, as in CSS.
      - A run interrupted by a state change resumes where its timeline is.
      - Anything Animated can't interpolate (a transform needing matrix interpolation) is reported through `onReducedEffect` with the reason, not dropped silently.
      - Runs don't hold `InteractionManager`, so react-native-web lists keep rendering beside a spinner.
    - `Slot` takes `dataSet`, rendered as `data-*` attributes on react-native-web and ignored on React Native.
    - Switch is verified on Android and React Native Windows, Button on Android. iOS and macOS are untested.

### Patch Changes

- Updated dependencies [a52b893]
- Updated dependencies [756cead]
- Updated dependencies [a52b893]
  - @defied/prism-core@0.5.0
  - @defied/prism-tokens@0.4.0
