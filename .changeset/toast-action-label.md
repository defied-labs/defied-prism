---
"@defied/prism-cli": patch
---

**A long toast action label no longer hides the text or the close button.** The text, the action and the close button shared one row, and only the text could shrink, so on a narrow screen a label such as "Benachrichtigungen anzeigen" squeezed the title and description to 0px wide, and a longer one pushed the close button past the toast's edge, where it was clipped and couldn't be clicked.

- The action now moves below the text when the text would otherwise get narrower than 8rem. With a short label, or on a wider screen, the layout is unchanged: action and close sit beside the text, at the same positions as before.
- The close button is pinned to the toast's top-end corner, where it already sat, so nothing can push it out. The toast keeps room for it on every row, and a toast is at least as tall as the button.
- A label longer than the row wraps onto more lines, making the button taller, instead of widening the toast. A single word wider than the button (very large text on a narrow screen) breaks as a last resort. Short labels look as before.
- Keyboard order is unchanged: the action, then the close button, even when the action sits below the text and the close button above it.

The close button's position and the action's wrapping are set per `position` variant, so they outweigh IconButton's `position: relative` and Button's `white-space: nowrap` whatever order the stylesheets load in. If you replaced the close button with a larger one, widen the toast's `padding-inline-end` to match.

Run `prism sync` to regenerate an installed Toast with this change.
