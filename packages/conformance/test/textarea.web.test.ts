import { describeWebEquivalence } from "./component";
import { spec } from "./specs/textarea";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 made the border transition and the focus ring
 * structured values, and moved disabled's cursor and each resize value into
 * `web`. Each serializes back to the same CSS in the same place (the cursor
 * was already the last declaration of its rule, each resize the only one of
 * its rule), so the compiled output is byte-identical and nothing renders
 * differently. Every computed property is compared, `resize` included, in
 * the resize=none and resize=both combinations.
 *
 * Format 2 also sets the root's weight to regular. Format 1 left it to the
 * page: vanilla CSS gave the control the UA's 400, Tailwind's preflight
 * inherited the page's. In Tailwind, format 1 is measured on a regular-weight
 * page (beforePage), so it shows what format 2 now pins everywhere.
 */
describeWebEquivalence(spec, {
  before: format1("textarea"),
  beforePage: { style: "font-weight:400", targets: ["tailwind"] },
  negative: {
    // The placeholder takes the text color
    change: (r) => ({ ...r, base: { ...r.base, _placeholder: { color: "{color.fg}" } } }),
    combination: spec.combinations.find((c) => !c.invalid && !c.disabled && !c.pointer && !c.focusVisible && !c.reducedMotion)!,
    expected: ["root.placeholderColor"],
  },
});
