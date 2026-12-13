import { describeParity } from "./component";
import { spec } from "./specs/radio-group";

/**
 * ADR-0001 D8 V9 for RadioGroup: the group, the first item, its control, the
 * radio (checked, hover gated off while disabled, keyboard focus, disabled,
 * invalid, and the cascade between them) and the checked indicator with its
 * fade-in agree with the browser in both orientations, both sizes, both
 * themes and under reduced motion. The radio <input> paints no text, so only
 * the text properties it declares are compared on it (paintsText: false).
 * The indicator's 50% resolves against the control, which declares no size:
 * the radio inside lays it out, in the browser and in Yoga alike, and the
 * radio's size is compared, so the control's measured box stands in.
 *
 * Layout intent this comparison can't see: the indicator is centered by
 * position: absolute + inset: 0 + margin: auto inside the control. The
 * browser resolves the auto margins to equal px, which is all that is
 * compared here (component.ts checks auto against the opposite side). Yoga
 * has historically not centered absolutely positioned children with auto
 * margins as CSS does, so the React Native template must be checked on a
 * device for an off-center dot; `inset: "25%"` with no size and no auto
 * margins draws the same dot on the web without auto margins.
 */
describeParity(spec, {
  compared: 8784,
  negative: {
    // The radio ignores checked: no primary fill, the resting border
    wrong: (n) => ({ ...n, rules: n.rules.filter((r) => !(r.target.slot === "radio" && r.when.self?.join() === "checked")) }),
    expected: {
      // Every checked combination: 8 states x 3 variant sets x 2 themes
      "radio.backgroundColor": 48,
      // Where checked's border is the winner: checked alone, with focus,
      // disabled (it sets no border) and under reduced motion, 4 states x 3
      // x 2, per side. Hover outranks it, and checked + invalid has its own
      // rule (left in place)
      "radio.borderTopColor": 24,
      "radio.borderRightColor": 24,
      "radio.borderBottomColor": 24,
      "radio.borderLeftColor": 24,
    },
  },
});
