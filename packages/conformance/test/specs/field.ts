/**
 * Field as Field.tsx renders it, inside the FieldGroup it is usually given:
 * a <fieldset> (field-group) with its <legend> (field-legend), around a
 * Field root <div> with its orientation as data-orientation, the FieldLabel
 * <label>, a stand-in for the control, the FieldDescription <p> and the
 * FieldError <p> (aria-live). Only the root takes variants: the template
 * builds every other slot's class and data-* from no variants.
 * Field's data-invalid/data-disabled select nothing in the recipe. No states.
 *
 * FieldLabel is the registry Label tagged data-slot="field-label": the
 * template renders Label's markup (its data-size="md", no data-dimmed outside
 * a disabled Field, no asterisk outside a required one) with Label's root
 * classes followed by field's label class. The runner styles a spec with its
 * own recipe only, so Label's classes and CSS can't be on this page: the
 * label carries field's label class alone and is not an element here. Not
 * covered by this spec: the label's looks (Label's own spec covers them) and
 * field's label slot over them, which declares nothing today. A declaration
 * added to that slot fails the coverage check until the label is measured.
 *
 * Layout intent the parity check can't see: on the web the <legend> is laid
 * out in the fieldset's border area, outside the flex container its content
 * forms, so the group's gap (space.4) doesn't apply between the legend and
 * the first field; only the legend's marginBottom (space.2) separates them.
 * A native group lays the legend out as its first flex child, which would add
 * the gap on top of that margin.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("field");

const group = '[data-slot="field-group"]';
const root = `${group} > [data-slot="field"]`;

export const spec: ComponentSpec<Combination> = {
  name: "field",
  recipe,
  elements: {
    group: { selector: group, slot: "group", inFlex: false },
    // Rendered in the fieldset's border area, not a flex item (see above); it declares no display
    legend: { selector: `${group} > [data-slot="field-legend"]`, slot: "legend", parent: "group", inFlex: false },
    root: { selector: root, slot: "root", parent: "group", inFlex: true },
    description: { selector: `${root} > [data-slot="field-description"]`, slot: "description", parent: "root", inFlex: true },
    error: { selector: `${root} > [data-slot="field-error"]`, slot: "error", parent: "root", inFlex: true },
  },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { orientation: "vertical" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) => {
    const none = { ...c, variants: {} };
    return (
      `<div class="${c.theme}"><fieldset data-slot="field-group" class="${classes("group", none)}">` +
      `<legend data-slot="field-legend" class="${classes("legend", none)}">${BOX(80)}</legend>` +
      `<div data-slot="field" ${data(c.variants)} class="${classes("root", c)}">` +
      // Label's own classes would come first (see above)
      `<label data-slot="field-label" data-size="md" class="${classes("label", none)}">${BOX(60)}</label>` +
      `${BOX(200, 36)}` +
      `<p data-slot="field-description" class="${classes("description", none)}">${BOX(160)}</p>` +
      `<p aria-live="polite" data-slot="field-error" class="${classes("error", none)}">${BOX(120)}</p>` +
      `</div></fieldset></div>`
    );
  },
  rootStates: () => [],
};
