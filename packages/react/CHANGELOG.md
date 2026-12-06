# @defied/prism-react

## 1.0.0

### Major Changes

- 3062317: \[+] Added scripts/check-release-deps.mjs: verifies internal package imports and CLI template imports/tokens exist in the versions npm users get; runs in CI against the next release's versions and in pnpm release before publish

  \[+] Added runtime package floors: prism init installs tokens/core/framework at ^<build-time version>; prism add/sync warn when installed versions are older (resolved through parent node_modules)

  \[+] Added resolveSlotChild to @defied/prism-react: unwraps lazy (server component) children for asChild

  \[+] Added tests: runtime floors/outdated check, theme command integration, sidebar recipe mobile stretch, lazy asChild children (Button, Link, Sidebar, Header, Slot)

  \[+] Added changesets for the theme, asChild, sidebar and runtime-floor fixes

  \[\*] prism theme writes the full primary family in every section (no empty dark blocks, primary-fg kept); empty sections omitted

  \[\*] Button/Link/SidebarLink/HeaderLink and Slot accept lazy children instead of throwing, rendering nothing or nesting links

  \[\*] Mobile sidebar panel stretches to full height (align-self: stretch in open/closed states)

  \[\*] Regenerated web and vue-demos components from the registry

  \[-] Removed unversioned runtime installs from prism init

### Minor Changes

- 2f5115b: Motion for components that changed state without animating:

  - Sidebar submenus grow open and shrink shut, so the entries below slide instead of jumping. A submenu that starts open doesn't animate on load.
  - Alert gains `open` (default `true`): set it false and the alert collapses out, then renders nothing; true grows it back. Removing the alert yourself still removes it instantly.
  - Avatar images fade in when they finish loading after the fallback showed; cached images appear at once.
  - Slider thumbs grow under the pointer and get a halo while dragged (`data-dragging` on the slider). The thumb position never eases, so dragging doesn't lag.
  - Data-table sort arrows turn over between ascending and descending.
  - New `useCollapse` hook (React + Vue), `measureCollapse` in core, `prism-expand` / `prism-collapse` keyframes in tokens, and a `_dragging` recipe state (`[data-dragging]`).

### Patch Changes

- 10c94d3: Next.js and consumer-override fixes:

  - Generated React components that use hooks, context or handlers start with `"use client"`, and `@defied/prism-react` ships as a client module, so they work in Next.js server components.
  - Button `asChild` styles a link (plain `<a>`, Next.js `<Link>`, router links) as a button; `disabled` and `loading` become `aria-disabled` and block activation.
  - Badge `status="primary"` uses the brand color, with new `primary-subtle`, `primary-subtle-fg` and `primary-border` tokens derived from `primary` by `prism theme`.
  - Link `asChild` + `external` keeps the "(opens in a new tab)" text inside the child.
  - Tailwind target: `className` overrides now replace Prism's classes instead of stacking (arbitrary-value utilities such as `bg-(--badge-bg)` instead of arbitrary properties).
  - `prism init` finds the stylesheet your app entry imports (e.g. `src/app/index.css`).
  - Generated components pass Biome's recommended rules.
  - Component manifests: `metadata.since` (the release a component first shipped in, stamped by `pnpm version`) replaces the unused `metadata.version`. Manifests from older registries that still carry `version` keep working.

- 3062317: \[\*] `asChild` works with children passed from a React Server Component (e.g. a Next.js `<Link>` written in a server component and passed into `Button`, `Link`, `SidebarLink` or `HeaderLink`). React can hand those over as a lazy reference rather than an element: `Button` and `Link` crashed in `Children.only`, `Slot` (Breadcrumb, Dialog, Drawer, Popover, Dropdown Menu, Tooltip triggers, HeaderBrand, VisuallyHidden) rendered nothing, and `SidebarLink` / `HeaderLink` nested the child link inside their own `<a>`. A still-loading reference suspends like it would anywhere else.

  \[+] Added `resolveSlotChild` to `@defied/prism-react`: unwraps a lazy child into its element; `Slot` uses it. Regenerated React components need this release of `@defied/prism-react`.

- Updated dependencies [10c94d3]
- Updated dependencies [3062317]
- Updated dependencies [552b488]
- Updated dependencies [2f5115b]
- Updated dependencies [3062317]
  - @defied/prism-core@1.0.0

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component

### Patch Changes

- Updated dependencies [2ae56e9]
  - @defied/prism-core@0.2.0
