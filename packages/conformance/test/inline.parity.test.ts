import { describeParity } from "./component";
import { spec } from "./specs/inline";

/** ADR-0001 D8 V9 for Inline: every gap, align, justify and wrap value, both themes. */
describeParity(spec, {
  compared: 392,
  negative: {
    // justify="start" (the default) packs items at the end instead
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) =>
        r.when.variants?.justify === "start" ? { ...r, style: { ...r.style, justifyContent: "flex-end" } } : r,
      ),
    }),
    // Every combination but the three other justify values, both themes
    expected: { "root.justifyContent": 22 },
  },
});
