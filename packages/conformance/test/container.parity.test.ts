import { describeParity } from "./component";
import { spec } from "./specs/container";

/**
 * ADR-0001 D8 V9 for Container: every size, both themes, in a parent wider
 * than every max width (see specs/container.ts), so each size clamps its
 * width and its auto inline margins center it with px on both sides.
 */
describeParity(spec, {
  compared: 130,
  negative: {
    // sm gets md's max width, and no size centers (its inline margins are lost)
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => {
        const { marginInline: _, ...style } = r.style as Record<string, unknown>;
        return { ...r, style: (r.when.variants?.size === "sm" ? { ...style, maxWidth: "48rem" } : style) as typeof r.style };
      }),
    }),
    // sm's width and max width, 2 themes; the margins of the 4 sizes that
    // clamp (full is none: its margins are 0px either way), 2 themes
    expected: { "root.maxWidth": 2, "root.width": 2, "root.marginLeft": 8, "root.marginRight": 8 },
  },
});
