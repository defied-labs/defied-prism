# @defied/prism-config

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

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component
