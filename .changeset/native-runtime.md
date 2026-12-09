---
"@defied/prism-core": minor
"@defied/prism-react": minor
---

Entry points for React Native:

- **Core:** the native resolver is also exported from a new `@defied/prism-core/styles` entry, which has no DOM code and no tailwind-merge, so native bundles don't pull in the root barrel.
- **React:** new `@defied/prism-react/native` entry with `useMachine`, `useControllableState` and `useComposedRefs`. It is the DOM-free subset for React Native templates. `useMachine` now imports from `@defied/prism-core/machine` instead of the root barrel.
