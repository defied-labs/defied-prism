import { describeParity } from "./component";
import { spec } from "./specs/pagination";

/**
 * ADR-0001 D8 V9 for Pagination: the nav, list, items, previous, the
 * current page (its border and fill, and hover over it), another page, the
 * ellipsis and next agree with the browser in both sizes and themes, in
 * link mode (<a>; a disabled previous / next is aria-disabled, which gates
 * hover off) and button mode (<button>; a disabled one is :disabled), on the
 * first page and the last: hover, focus ring, hover with focus, and reduced
 * motion.
 */
describeParity(spec, {
  compared: 28036,
  negative: {
    // The current page loses its look: transparent border, no fill
    wrong: (n) => ({ ...n, rules: n.rules.filter((r) => !r.when.self?.includes("current")) }),
    // All 116 combinations lose the border, on every side; the fill too,
    // except the 12 with the pointer on the current page, where the hover
    // fill is right either way
    expected: {
      "current.borderTopColor": 116,
      "current.borderRightColor": 116,
      "current.borderBottomColor": 116,
      "current.borderLeftColor": 116,
      "current.backgroundColor": 104,
    },
  },
});
