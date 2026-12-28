# @defied/prism-vue

## 0.4.0

### Minor Changes

- ffee0e7: **Fixes for bugs that only show in a real browser, in React and Vue.** Run `prism sync` to regenerate installed components with these changes.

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

### Patch Changes

- Updated dependencies [ffee0e7]
  - @defied/prism-core@0.6.0

## 0.3.3

### Patch Changes

- 4435a3e: **The npm page links to the docs site.** The homepage of each of these packages is now https://prism.defied.dev instead of the GitHub README; the repository link still goes to GitHub. `@defied/prism-react-native` keeps the README until the site documents it.
- Updated dependencies [4435a3e]
  - @defied/prism-core@0.5.1

## 0.3.2

### Patch Changes

- Updated dependencies [cc0eb7f]
- Updated dependencies [a59c727]
- Updated dependencies [a52b893]
- Updated dependencies [756cead]
- Updated dependencies [cc0eb7f]
- Updated dependencies [cc0eb7f]
  - @defied/prism-core@0.5.0

## 0.3.1

### Patch Changes

- Updated dependencies [fd3a70e]
  - @defied/prism-core@0.4.0

## 0.3.0

### Minor Changes

- 2f5115b: Motion for components that changed state without animating:

  - Sidebar submenus grow open and shrink shut, so the entries below slide instead of jumping. A submenu that starts open doesn't animate on load.
  - Alert gains `open` (default `true`): set it false and the alert collapses out, then renders nothing; true grows it back. Removing the alert yourself still removes it instantly.
  - Avatar images fade in when they finish loading after the fallback showed; cached images appear at once.
  - Slider thumbs grow under the pointer and get a halo while dragged (`data-dragging` on the slider). The thumb position never eases, so dragging doesn't lag.
  - Data-table sort arrows turn over between ascending and descending.
  - New `useCollapse` hook (React + Vue), `measureCollapse` in core, `prism-expand` / `prism-collapse` keyframes in tokens, and a `_dragging` recipe state (`[data-dragging]`).

### Patch Changes

- Updated dependencies [10c94d3]
- Updated dependencies [552b488]
- Updated dependencies [2f5115b]
- Updated dependencies [3062317]
  - @defied/prism-core@0.3.0

## 0.2.0

### Minor Changes

- 2ae56e9: Added header component

### Patch Changes

- Updated dependencies [2ae56e9]
  - @defied/prism-core@0.2.0
