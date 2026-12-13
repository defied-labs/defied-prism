import { themes } from "@defied/prism-tokens";

import { describeWebEquivalence } from "./component";
import { spec } from "./specs/pagination";
import { format1 } from "./specs/load";

/** color.ghost-hover (#rrggbb) as the harness reports computed colors, per theme */
const ghostHover = (theme: keyof typeof themes) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(themes[theme]["ghost-hover"].slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, 1)`;
};

/**
 * ADR-0001 phase 2: format 2 moved the list's list-style and the controls'
 * font-family: inherit, white-space and cursors (resting and disabled) into
 * `web`, and wrote the controls' background transition and focus ring as
 * structured values. `web` declarations print at the end of their rule; no
 * other declaration in those rules overrides them (font-family: inherit is
 * a longhand), and the structured values serialize to the format-1 strings,
 * with one documented, intended exception:
 *
 * the pointer over the current page. `_current` and `_hoverAny` are equally
 * specific; vanilla CSS takes the later `_hoverAny` (the hover fill), but
 * Tailwind emits arbitrary variants (`[&:is([aria-current]…)]:`) after
 * `not-aria-disabled:hover:`, so in format 1 the current page kept its
 * bg-subtle fill under the pointer in Tailwind only. Format 2 states the
 * hover fill in a `_current > _hoverAny` rule on the link slot (only pages
 * carry aria-current): Tailwind now renders what vanilla CSS (and the native
 * resolver) always did. Below, format 1's current page under the pointer, in
 * link and button mode, must have the hover fill in Tailwind (the fix);
 * vanilla CSS must match format 1 unchanged, as it always had it. Button
 * mode here carries only pagination's classes (see specs/pagination.ts): in
 * the template a page is a ghost Button, whose more specific hover rule
 * already won in format 1, so users see the fix in link mode (getHref) only.
 */
describeWebEquivalence(spec, {
  before: format1("pagination"),
  expectChange: {
    change: (element, values, c) =>
      element === "current" && c.target === "current" && c.pointer
        ? { ...values, "background-color": ghostHover(c.theme) }
        : values,
    // The current page hovered: link page 1 and 10, button page 1, x 2 themes x 2 sizes
    count: 12,
    targets: ["tailwind"],
  },
  negative: {
    change: (r) => ({ ...r, slots: { ...r.slots, next: { ...r.slots!.next, fontWeight: "{weight.bold}" } } }),
    combination: spec.combinations[0]!,
    expected: ["next.font-weight"],
  },
});
