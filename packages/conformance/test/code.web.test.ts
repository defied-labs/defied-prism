import { describeWebEquivalence } from "./component";
import { spec } from "./specs/code";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 moved Code's line-height: inherit, white-space,
 * overflow-wrap and box-decoration-break into `web`. They print at the end of
 * the same rule, and no other declaration in it sets those properties (nor
 * does Tailwind's preflight on <code>), so nothing renders differently.
 */
describeWebEquivalence(spec, {
  before: format1("code"),
  negative: {
    change: (r) => ({ ...r, base: { ...r.base, paddingInline: "0.5em" } }),
    combination: spec.combinations[0]!,
    // The wider padding also widens its border box
    expected: ["root.box", "root.padding-left", "root.padding-right", "root.padding-inline-start", "root.padding-inline-end"],
  },
});
