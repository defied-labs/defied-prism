# @defied/prism-react-native

## 0.1.1

### Patch Changes

- Updated dependencies [ffee0e7]
  - @defied/prism-core@0.6.0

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

- Updated dependencies [cc0eb7f]
- Updated dependencies [a59c727]
- Updated dependencies [a52b893]
- Updated dependencies [756cead]
- Updated dependencies [a52b893]
- Updated dependencies [cc0eb7f]
- Updated dependencies [cc0eb7f]
  - @defied/prism-core@0.5.0
  - @defied/prism-tokens@0.4.0
