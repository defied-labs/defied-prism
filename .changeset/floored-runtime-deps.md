---
"@defied/prism-cli": patch
---

Runtime package versions:

- `prism init` installs `@defied/prism-tokens`, `@defied/prism-core` and `@defied/prism-react` / `@defied/prism-vue` at `^<version the templates were built against>` instead of whatever `latest` is, so templates never land next to a runtime release that lacks their imports or tokens.
- `prism add` and `prism sync` warn when installed runtime packages are older than the generated components need, with the install command to fix it.
