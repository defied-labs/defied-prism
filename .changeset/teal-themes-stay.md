---
"@defied/prism-tokens": patch
"@defied/prism-cli": patch
---

`prism theme` / `prism init --primary` theme files no longer depend on which tokens.css version is installed:

\[*] The colors you set and everything derived from them (primary-fg/hover/active, primary-subtle, primary-subtle-fg, primary-border, ring, link, link-hover) are always written, even when they equal the CLI's bundled defaults. Before, `--dark-primary #1db6a5` matched the new teal defaults and wrote empty dark sections, and `primary-fg` was dropped, so apps on an older tokens.css lost the teal in dark mode
\[*] Sections with no colors are left out instead of written as empty blocks
\[+] Added `themedTokens(overrides)` to @defied/prism-tokens: the tokens a theme sets from its overrides
\[+] Added theme-command integration tests covering --primary, --dark-primary and both together
