import { describeWebEquivalence } from "./component";
import { spec } from "./specs/text";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 moved truncate's text-overflow and white-space
 * into `web`. They already followed overflow in the same rule, so the CSS is
 * unchanged; overflow: hidden stays shared.
 */
describeWebEquivalence(spec, {
  before: format1("text"),
  negative: {
    change: (r) => ({ ...r, variants: { ...r.variants, truncate: { true: { ...r.variants!.truncate!.true!, overflow: "visible" } } } }),
    combination: spec.combinations.find((c) => c.variants.truncate === true)!,
    expected: ["root.overflow-x", "root.overflow-y", "root.overflow-block", "root.overflow-inline"],
  },
});
