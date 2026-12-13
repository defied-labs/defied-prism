import { describeParity } from "./component";
import { spec } from "./specs/field";

/**
 * ADR-0001 D8 V9 for Field: the group (a <fieldset>, its UA margin, padding,
 * border and min-width reset), its legend, and the field's root, description
 * and error agree with the browser in both orientations and both themes.
 * The FieldLabel (the registry Label) isn't compared here: see specs/field.ts.
 */
describeParity(spec, {
  compared: 268,
  negative: {
    // The error message loses its rules: it inherits the root's text (the
    // page's color, size and leading) instead of its danger color and xs
    // size; its margin 0 is also native's default, so that can't show
    wrong: (n) => ({ ...n, rules: n.rules.filter((r) => r.target.slot !== "error") }),
    expected: { "error.color": 4, "error.fontSize": 4, "error.lineHeight": 4 },
  },
});
