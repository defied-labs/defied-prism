import { describeWebEquivalence } from "./component";
import { spec } from "./specs/heading";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 moved text-wrap: balance into `web`. It was
 * already the base's last declaration, so the CSS is unchanged.
 */
describeWebEquivalence(spec, {
  before: format1("heading"),
  negative: {
    change: (r) => ({ ...r, variants: { ...r.variants, size: { ...r.variants!.size!, md: { ...r.variants!.size!.md!, letterSpacing: "0" } } } }),
    combination: spec.combinations.find((c) => c.variants.size === "md")!,
    expected: ["root.letter-spacing"],
  },
});
