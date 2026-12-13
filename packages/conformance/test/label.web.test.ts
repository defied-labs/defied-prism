import { describeWebEquivalence } from "./component";
import { spec } from "./specs/label";
import { format1 } from "./specs/load";

/** ADR-0001 phase 2: format 2 moved dimmed's cursor into `web`; nothing renders differently. */
describeWebEquivalence(spec, {
  before: format1("label"),
  negative: {
    change: (r) => ({ ...r, variants: { ...r.variants, dimmed: { true: { opacity: "0.4", web: { cursor: "not-allowed" } } } } }),
    combination: spec.combinations.find((c) => c.variants.dimmed === true)!,
    // Opacity is the root's own; the asterisk only shows it
    expected: ["root.opacity"],
  },
});
