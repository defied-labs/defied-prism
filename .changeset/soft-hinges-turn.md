---
"@defied/prism-core": minor
"@defied/prism-react": minor
"@defied/prism-vue": minor
"@defied/prism-tokens": minor
"@defied/prism-style-engine": minor
---

Motion for components that changed state without animating:

- Sidebar submenus grow open and shrink shut, so the entries below slide instead of jumping. A submenu that starts open doesn't animate on load.
- Alert gains `open` (default `true`): set it false and the alert collapses out, then renders nothing; true grows it back. Removing the alert yourself still removes it instantly.
- Avatar images fade in when they finish loading after the fallback showed; cached images appear at once.
- Slider thumbs grow under the pointer and get a halo while dragged (`data-dragging` on the slider). The thumb position never eases, so dragging doesn't lag.
- Data-table sort arrows turn over between ascending and descending.
- New `useCollapse` hook (React + Vue), `measureCollapse` in core, `prism-expand` / `prism-collapse` keyframes in tokens, and a `_dragging` recipe state (`[data-dragging]`).
