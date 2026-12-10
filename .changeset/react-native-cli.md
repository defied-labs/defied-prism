---
"@defied/prism-cli": minor
"@defied/prism-react-native": minor
---

React Native support (experimental):

- **CLI:** new `react-native` framework.
  - `prism init --framework react-native` writes a `prism.json` with no `styling`, and `init` also picks the framework when the project's `package.json` has `react-native`.
  - `prism add` and `prism sync` inject the component's compiled native recipe.
  - Components whose recipe isn't portable are refused, with the declarations that block them, as are components without a React Native template. `add`, `sync` and `init` check every component they would write, dependencies included, before writing anything, and report every refusal at once.
  - Portable components with no web/native parity test install with a warning.
  - `--style` and `--primary` are web only and are rejected for React Native. `prism theme` refuses in a React Native project.
  - `prism.json` is now validated when it's read: framework, styling, components path, registry path and the components list. `init` rejects an empty `--components-path`.
- **Registry:** Switch ships a React Native template.
- **`@defied/prism-react-native`:** first release. It renders the components `prism add` generates, with tokens, themes, interaction states and motion. Verified on Android and React Native Windows; iOS and macOS are untested.
