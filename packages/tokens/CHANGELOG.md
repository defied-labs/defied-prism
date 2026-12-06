# @defied/prism-tokens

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

- 2f5115b: Motion for components that changed state without animating:

  - Sidebar submenus grow open and shrink shut, so the entries below slide instead of jumping. A submenu that starts open doesn't animate on load.
  - Alert gains `open` (default `true`): set it false and the alert collapses out, then renders nothing; true grows it back. Removing the alert yourself still removes it instantly.
  - Avatar images fade in when they finish loading after the fallback showed; cached images appear at once.
  - Slider thumbs grow under the pointer and get a halo while dragged (`data-dragging` on the slider). The thumb position never eases, so dragging doesn't lag.
  - Data-table sort arrows turn over between ascending and descending.
  - New `useCollapse` hook (React + Vue), `measureCollapse` in core, `prism-expand` / `prism-collapse` keyframes in tokens, and a `_dragging` recipe state (`[data-dragging]`).

### Patch Changes

- 3062317: `prism theme` / `prism init --primary` theme files no longer depend on which tokens.css version is installed:

  \[_] The colors you set and everything derived from them (primary-fg/hover/active, primary-subtle, primary-subtle-fg, primary-border, ring, link, link-hover) are always written, even when they equal the CLI's bundled defaults. Before, `--dark-primary #1db6a5` matched the new teal defaults and wrote empty dark sections, and `primary-fg` was dropped, so apps on an older tokens.css lost the teal in dark mode
  \[_] Sections with no colors are left out instead of written as empty blocks
  \[+] Added `themedTokens(overrides)` to @defied/prism-tokens: the tokens a theme sets from its overrides
  \[+] Added theme-command integration tests covering --primary, --dark-primary and both together

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component
