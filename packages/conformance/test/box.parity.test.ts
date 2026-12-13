import { describeParity } from "./component";
import { spec } from "./specs/box";

/** ADR-0001 D8 V9 for Box: every padding and background, both themes. */
describeParity(spec, {
  compared: 156,
  negative: {
    // Subtle and muted swap backgrounds
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => {
        const v = r.when.variants?.background;
        if (v !== "subtle" && v !== "muted") return r;
        return { ...r, style: { ...r.style, backgroundColor: v === "subtle" ? "{color.muted}" : "{color.bg-subtle}" } };
      }),
    }),
    expected: { "root.backgroundColor": 4 },
  },
});
