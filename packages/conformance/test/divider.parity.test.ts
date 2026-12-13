import { describeParity } from "./component";
import { spec } from "./specs/divider";

/**
 * ADR-0001 D8 V9 for Divider: both orientations, both themes, each in the
 * flex parent it is laid out in (a column for the <hr>, a row for the
 * vertical separator).
 */
describeParity(spec, {
  compared: 54,
  negative: {
    // The vertical divider stops stretching to the row's height
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) =>
        r.when.variants?.orientation === "vertical" ? { ...r, style: { ...r.style, alignSelf: "center" } } : r,
      ),
    }),
    expected: { "root.alignSelf": 2 },
  },
});
