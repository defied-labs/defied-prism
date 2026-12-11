---
"@defied/prism-cli": patch
---

Button's recipe moved to format 2, so the same data drives React Native. On the web, computed styles are unchanged in every variant, size, state and theme (measured in Chromium for vanilla CSS and Tailwind) except one:

- The root's `transition` no longer lists `box-shadow`. Button sets no box-shadow, so that entry animated nothing. If you added a shadow to Button and relied on it transitioning, add `box-shadow` to the transition yourself.
- The spinner's open ring is written as per-side `border-*-color` declarations instead of the `border-color` shorthand, and its animation duration as `700ms`. They compute to the same values.

Also fixed in the React template: when `loading` or `disabled` turned off, `data-state` kept saying `"loading"` / `"disabled"` for one commit, long enough for the browser to paint the loading look on a finished button. It now says `"idle"` in the same commit.
