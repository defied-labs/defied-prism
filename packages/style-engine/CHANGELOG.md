# @defied/prism-style-engine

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

### Patch Changes

- Updated dependencies [10c94d3]
  - @defied/prism-tokens@0.3.0

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component

### Patch Changes

- Updated dependencies [2ae56e9]
  - @defied/prism-tokens@0.2.0
