---
"@defied/prism-core": minor
"@defied/prism-react": minor
"@defied/prism-vue": minor
"@defied/prism-cli": minor
---

**Fixes for bugs that only show in a real browser, in React and Vue.** Run `prism sync` to regenerate installed components with these changes.

- **Dialog and Drawer return focus to what opened them.** Closing one left focus on `<body>`: the trigger was focused while the page was still `inert`, which browsers ignore. This fix is in `@defied/prism-core`, so updating the package is enough for components you already have. Regenerated ones also return it when an `autoFocus` field took focus first, and when the trigger never had it (Safari doesn't focus a clicked button).
- **Dialog and Drawer don't move focus when `closeOnEscape` or `closeOnOutsideClick` changes while open.** With `closeOnOutsideClick={!dirty}`, the first keystroke sent focus back to the first field.
- **Dialog and Drawer can be server-rendered with `defaultOpen`.** The page failed to hydrate. The content now renders right after hydration. In Vue, a server-rendered page with a closed Dialog or Drawer had the same problem.
- **Releasing the pointer away from a Button no longer clicks it**, as with a native button.
- **Calendar doesn't read the date while prerendering.** `next build` failed on it with Cache Components on, and a page built on an earlier day failed to hydrate. Today is now marked after hydration. Until then, a Calendar without `value`, `defaultValue`, `month`, `defaultMonth` or `today` shows an empty five-week month, so it changes height if this month has four or six.
- **Select, Combobox, DropdownMenu, Popover and Tooltip stay on screen.** They are positioned with [Floating UI](https://floating-ui.com): they flip to the other side when there is no room (a popup beside its trigger moves above or below it on a narrow screen), slide to stay in the viewport, scroll when they are taller than the space left, and are no longer clipped by a scrolling container such as a DataTable. They stay where they were in the DOM, with no portal.
- **Combobox shows and submits its real value.** A controlled `value` now wins when the app doesn't accept a change. A value whose item loads later shows its text once the item appears, and keeps it if the item goes away. Typed text that isn't an item goes back to the selected item's text when focus leaves or on Enter; before, the form submitted the old selection while the input showed something else. `onInputValueChange` is called with the restored text. A long list is no longer a stop in the tab order, and keys pressed while composing Japanese, Chinese or Korean text are left to the input method.

**What can look different:** an open popup is `position: fixed` and its `top`, `left` and `margin` are set inline, so CSS that moved it with those properties no longer does (its margin towards the trigger still sets the gap). A percentage width on a popup is now relative to the viewport; use `var(--prism-anchor-width)` for the trigger's width. `align="start"` and `"end"` follow the reading direction on right-to-left pages. A popup whose trigger is scrolled out of its container stays visible; it used to be clipped with it. A Popover or DropdownMenu clips what sticks out of it, such as an arrow, only while it is too tall for the screen and scrolls.

Generated stylesheets no longer say "Do not edit": they are yours to edit, and the comment now says that `prism sync` overwrites them.

New runtime API: `anchorPopup` in `@defied/prism-core`, and `useAnchor` and `useHydrated` in `@defied/prism-react` and `@defied/prism-vue`. `onDismiss` also accepts functions for `escape` and `outside`, and `trapFocus` an `opener`. `@defied/prism-core` now depends on `@floating-ui/dom`.
