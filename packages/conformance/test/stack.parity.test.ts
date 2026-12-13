import { describeParity } from "./component";
import { spec } from "./specs/stack";

/** ADR-0001 D8 V9 for Stack: every gap, align and justify value, both themes. */
describeParity(spec, {
  compared: 312,
  negative: {
    // align="stretch" (the default) aligns items to the start instead
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) =>
        r.when.variants?.align === "stretch" ? { ...r, style: { ...r.style, alignItems: "flex-start" } } : r,
      ),
    }),
    // Every combination but the three other align values, both themes
    expected: { "root.alignItems": 18 },
  },
});
