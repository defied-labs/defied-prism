---
"@defied/prism-tokens": minor
---

New `@defied/prism-tokens/tokens.native.json`: every token normalized for platforms without CSS (React Native first), so a native runtime never parses a CSS string.

- Lengths in dp (16 per rem), colors as `#rrggbbaa`, durations in ms, easings as bezier arrays, shadows as `{ x, y, blur, spread, color }` layers, line heights as a multiplier of the font size, font weights as `"100"`–`"900"`.
- Fonts map to the platform's system font (`null`); the native runtime picks the monospace face.
- The portable keyframes (`spin`, `fade-in`, `fade-out`, `scale-in`, `scale-out`, `pulse`, `pop-in`, `countdown`) ship as frames of opacity and transform, kept equal to their tokens.css definitions by a test.
- The build fails on any value it can't normalize, instead of shipping something native would read differently.
- Also exported from the package entry: `buildTokensNative()`, `NATIVE_KEYFRAMES`, `NATIVE_FONTS`. `tokens.css`, `tailwind.css` and `tokens.json` are unchanged.
