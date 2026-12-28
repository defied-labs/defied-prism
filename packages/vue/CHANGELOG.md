# @defied/prism-vue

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
