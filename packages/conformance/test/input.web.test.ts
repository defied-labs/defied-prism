import { describeWebEquivalence } from "./component";
import { spec } from "./specs/input";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 made the border transition and the focus ring
 * structured values and moved disabled's cursor into `web`. Each serializes
 * back to the same CSS in the same place (the cursor was already the last
 * declaration of its rule), so the compiled output is byte-identical and
 * nothing renders differently.
 *
 * Format 2 also sets the root's weight to regular. Format 1 left it to the
 * page: vanilla CSS gave the control the UA's 400, Tailwind's preflight
 * inherited the page's. In Tailwind, format 1 is measured on a regular-weight
 * page (beforePage), so it shows what format 2 now pins everywhere.
 */
describeWebEquivalence(spec, {
  before: format1("input"),
  beforePage: { style: "font-weight:400", targets: ["tailwind"] },
  negative: {
    // Invalid takes the hover border
    change: (r) => ({ ...r, base: { ...r.base, _invalid: { borderColor: "{color.fg}" } } }),
    combination: spec.combinations.find((c) => c.invalid && !c.pointer && !c.focusVisible && !c.disabled)!,
    // Chromium reports each physical side and its logical alias
    expected: [
      "root.border-block-end-color",
      "root.border-block-start-color",
      "root.border-bottom-color",
      "root.border-inline-end-color",
      "root.border-inline-start-color",
      "root.border-left-color",
      "root.border-right-color",
      "root.border-top-color",
    ],
  },
});
