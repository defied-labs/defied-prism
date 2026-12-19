---
"@defied/prism-cli": patch
---

**Toast handles long content.**

- **A toast is never taller than the screen.** The toaster is fixed, so it can't scroll: with very large text, a long description made a toast taller than the screen and pushed its top, close button included, off it. The text and the action now sit in a new `toast-body` element, at most the screen's height less the toaster's margins and the toast's padding, which scrolls when its contents are taller. The close button and the progress bar stay outside it, so they stay in place while the text scrolls. Ordinary toasts are unchanged. If you style the toast's row layout (its `display`, `gap` or `flex-wrap`), move that to `[data-slot="toast-body"]`.
- **A long word breaks.** A URL, an ID or a file path in a title or description wraps inside the toast instead of running under the action and close buttons.
- **Even margins next to a classic scrollbar.** The toaster's maximum width came from `100vw`, which includes a Windows or Linux scrollbar, so a toast sat 1px from one edge and 16px from the other. It now uses the width the page actually has.

**Vue: the toast's and the alert's close icons draw as in React.** Their templates wrote `strokeWidth` and `strokeLinecap`, React's names, which Vue passes through as-is and SVG ignores, so the icon drew a thinner, square-capped cross. They now use `stroke-width` and `stroke-linecap`.

Run `prism sync` to regenerate installed components with these changes.
