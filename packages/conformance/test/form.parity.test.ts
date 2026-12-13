import { describeParity } from "./component";
import { spec } from "./specs/form";

/** ADR-0001 D8 V9 for Form: the column layout and its gap, both themes (no variants, no states). */
describeParity(spec, {
  compared: 20,
  negative: {
    // The fields' gap shrinks from space.6 to space.4
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => ("gap" in r.style ? { ...r, style: { ...r.style, gap: "{space.4}" } } : r)),
    }),
    expected: { "root.rowGap": 2, "root.columnGap": 2 },
  },
});
