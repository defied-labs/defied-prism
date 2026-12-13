import { describeParity } from "./component";
import { spec } from "./specs/icon-button";

/**
 * ADR-0001 D8 V9 for IconButton: the root, its icon (1.25em of the root's
 * font size) and its spinner (per-side currentColor borders, the spin
 * keyframes) agree with the browser in every variant and size, every
 * interaction state including the ones the web gates off, loading,
 * disabled, both themes and reduced motion. Ghost's color is web-only
 * `inherit`: native text inherits the page's, as the browser does.
 *
 * Loading's own rule ([data-state="loading"]) carries only a web cursor, so
 * the "loading" root state resolves to nothing native and no parity value
 * depends on it: loading shows natively through the spinner part the
 * template renders, the hover and press it gates off, and the focus ring it
 * keeps. data-state="loading" is load-bearing in the web test instead,
 * whose negative control drops that cursor.
 */
describeParity(spec, {
  compared: 8188,
  negative: {
    // The spinner closes its gap, and ghost colors its text instead of inheriting it
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => {
        if (r.target.part === "spinner" && r.style.borderRightColor) return { ...r, style: { ...r.style, borderRightColor: "currentColor" } };
        if (r.when.variants?.variant === "ghost" && !r.when.root && !r.target.part) return { ...r, style: { ...r.style, color: "{color.fg}" } };
        return r;
      }),
    }),
    // The open side in every loading combination; in ghost, the text color
    // and what follows it: the icon's text, the spinner's text and its three
    // currentColor sides
    expected: {
      "spinner.borderRightColor": spec.combinations.filter((c) => c.loading).length,
      ...Object.fromEntries(
        ["Top", "Bottom", "Left"].map((side) => [
          `spinner.border${side}Color`,
          spec.combinations.filter((c) => c.variants.variant === "ghost" && c.loading).length,
        ]),
      ),
      "root.color": spec.combinations.filter((c) => c.variants.variant === "ghost").length,
      "icon.color": spec.combinations.filter((c) => c.variants.variant === "ghost" && !c.loading).length,
      "spinner.color": spec.combinations.filter((c) => c.variants.variant === "ghost" && c.loading).length,
    },
  },
});
