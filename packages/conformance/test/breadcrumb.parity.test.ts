import { describeParity } from "./component";
import { spec } from "./specs/breadcrumb";

/**
 * ADR-0001 D8 V9 for Breadcrumb: the nav, list, items, separators, the link
 * (inheriting the muted color; fg and underlined on hover; the focus ring),
 * the ellipsis button (hover, focus ring) and the current page agree with
 * the browser in both sizes and themes, with reduced motion.
 */
describeParity(spec, {
  compared: 3012,
  negative: {
    // The link ignores hover: it keeps the inherited muted color and no underline
    wrong: (n) => ({ ...n, rules: n.rules.filter((r) => !(r.target.slot === "link" && r.when.self?.includes("hoverAny"))) }),
    expected: { "link.color": 8, "link.textDecorationLine": 8 },
  },
});
