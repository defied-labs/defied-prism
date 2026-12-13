/**
 * Divider as Divider.tsx renders it (not decorative): horizontal, an <hr>
 * in a column; vertical, a <div role="separator" aria-orientation="vertical">
 * in a row of 20px-tall items, so alignSelf: stretch has something to
 * stretch to. Both parents are display:flex, so flexShrink and alignSelf
 * take part in layout as they would in a Stack or an Inline.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("divider");

function divider(classes: string, c: Combination): string {
  const common = `data-slot="divider" ${data(c.variants)} class="${classes}"`;
  if (c.variants.orientation === "vertical") {
    return (
      `<div style="display:flex;flex-direction:row">${BOX(40, 20)}` +
      `<div role="separator" aria-orientation="vertical" ${common}></div>${BOX(40, 20)}</div>`
    );
  }
  return `<div style="display:flex;flex-direction:column">${BOX()}<hr ${common}>${BOX()}</div>`;
}

export const spec: ComponentSpec<Combination> = {
  name: "divider",
  recipe,
  // An <hr> or separator <div>: no text of its own (the UA gives <hr> a gray color)
  elements: { root: { selector: '[data-slot="divider"]', slot: "root", inFlex: true, paintsText: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { orientation: "horizontal" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) => `<div class="${c.theme}">${divider(classes("root", c), c)}</div>`,
  rootStates: () => [],
};
