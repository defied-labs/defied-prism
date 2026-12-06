# @defied/prism-cli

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
