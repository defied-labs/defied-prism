import { describeWebEquivalence } from "./component";
import { spec } from "./specs/breadcrumb";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 moved the list's list-style, the link's
 * color: inherit and the ellipsis's color, font and cursor into `web`, and
 * wrote the link's transition and both focus rings as structured values.
 * `web` declarations print at the end of their rule, which reorders only
 * declarations no other one in the rule overrides (the ellipsis's `font:
 * inherit` still follows every other declaration it could reset), and the
 * structured values serialize to the format-1 strings: nothing renders
 * differently.
 */
describeWebEquivalence(spec, {
  before: format1("breadcrumb"),
  negative: {
    change: (r) => ({ ...r, slots: { ...r.slots, page: { ...r.slots!.page, fontWeight: "{weight.bold}" } } }),
    combination: spec.combinations[0]!,
    expected: ["page.font-weight"],
  },
});
