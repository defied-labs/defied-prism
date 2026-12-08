---
"@defied/prism-tokens": patch
"@defied/prism-core": patch
"@defied/prism-style-engine": patch
"@defied/prism-cli": patch
---

Tabs no longer widen the page:

- Inactive panels used to wait translated beside the selected one so they could slide in. A translated box counts as scrollable overflow, so every Tabs added a horizontal scrollbar (a 1440px page scrolled to 2376px). Panels now rest untranslated; on a change only the incoming and outgoing panels slide (`data-motion="enter"` / `"exit"`), and the root clips overflow only while they move (`data-sliding`), so tab lists, tooltips and menus are never clipped at rest.
- New `prism-swap-in` / `prism-swap-out` keyframes in tokens.css, and `_entering`, `_exiting`, `_sliding` recipe states in the style engine.
- tokens.css defines every keyframes name once (now tested).
- The release check also verifies that keyframes used by registry recipes exist in the tokens release `prism init` installs.

Regenerate tabs (`prism add tabs`) and upgrade `@defied/prism-tokens` to pick it up.
