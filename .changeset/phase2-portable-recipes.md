---
"@defied/prism-cli": patch
---

21 components are now native-ready (ADR-0001 phase 2). Code, Heading, Label, Text, Avatar, Breadcrumb, IconButton, Input, Pagination, RadioGroup and Textarea moved to recipe format 2, so the same data drives React Native. They join Box, Button, Container, Divider, EmptyState, Field, Form, Inline, Stack and Switch. Each has a parity test: the native resolver matches the browser's computed values in every combination, vanilla CSS and Tailwind.

On the web, computed styles are unchanged in every variant, size, state and theme, measured in Chromium against the format-1 recipes. The exceptions:

- **Tailwind, RadioGroup:** a checked and invalid radio now shows the danger border, as vanilla CSS always did. Before, Tailwind kept the primary border, because it orders `aria-invalid:` before the arbitrary `[&:is(:checked,…)]:` variant.
- **Tailwind, Pagination with `getHref`:** the current page under the pointer now shows the hover fill, as vanilla CSS always did. Before, Tailwind kept the current page's fill. Without `getHref` (pages as buttons), Button's own hover already won, so nothing changes there.
- **Pagination:** previous and next no longer carry `aria-current` styles. Pagination never sets `aria-current` on them, so those rules never matched.
- **IconButton:** the root's `transition` no longer lists `box-shadow` (React Native can't animate shadows). IconButton sets no box-shadow itself, but a shadow you add through `className` (`hover:shadow-md`, say) now changes instantly instead of fading; add a `transition` of your own to keep it. Pagination's previous and next buttons render through IconButton.
- **Tailwind, IconButton, Input, Switch, Textarea:** the control now sets its font weight to `weight.regular`. In vanilla CSS it already had the browser's 400 for form controls; with Tailwind (whose preflight makes controls inherit fonts) it took its parent's weight, so inside bold or light text it now stays regular, and an Input or Textarea sized by `size`/`rows` can change width slightly. Native always matched vanilla CSS: a `TextInput` doesn't inherit text styles.
- Web-only declarations (cursors, `appearance`, `user-select`, font resets) print at the end of their rule, so the generated CSS changes order; it computes to the same values. The spinner's `border-color` became per-side longhands and `0.7s` became `700ms`, with the same computed values.

Build: a recipe whose state rules are equally specific, can apply together and set one property to different values is now rejected when vanilla CSS and Tailwind would pick different winners. A shorthand and its longhand count as one property (`borderColor` and `borderTopColor`), as do a logical side and its physical one (`paddingInline` and `paddingLeft`). The error names both rules and the fix: a combined rule such as `"_current": { "_hoverAny": { … } }`. This applies to your own recipes too.
