/**
 * EmptyState as EmptyState.tsx renders it with every part: the root <div>,
 * the icon (aria-hidden), the title (an <h3>, the default headingLevel), the
 * description <p> and the actions row, each with the size as data-size.
 * Text is fixed-size boxes. No states.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("empty-state");

const root = '[data-slot="empty-state"]';

export const spec: ComponentSpec<Combination> = {
  name: "empty-state",
  recipe,
  elements: {
    root: { selector: root, slot: "root", inFlex: false },
    icon: { selector: `${root} > [data-slot="empty-state-icon"]`, slot: "icon", parent: "root", inFlex: true },
    title: { selector: `${root} > [data-slot="empty-state-title"]`, slot: "title", parent: "root", inFlex: true },
    description: { selector: `${root} > [data-slot="empty-state-description"]`, slot: "description", parent: "root", inFlex: true },
    actions: { selector: `${root} > [data-slot="empty-state-actions"]`, slot: "actions", parent: "root", inFlex: true },
  },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { size: "md" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) => {
    const d = data(c.variants);
    return (
      `<div class="${c.theme}"><div data-slot="empty-state" ${d} class="${classes("root", c)}">` +
      `<div aria-hidden="true" data-slot="empty-state-icon" ${d} class="${classes("icon", c)}">${BOX(16, 16)}</div>` +
      `<h3 data-slot="empty-state-title" ${d} class="${classes("title", c)}">${BOX(120)}</h3>` +
      `<p data-slot="empty-state-description" ${d} class="${classes("description", c)}">${BOX(200)}</p>` +
      `<div data-slot="empty-state-actions" ${d} class="${classes("actions", c)}">${BOX(60, 24)}${BOX(60, 24)}</div>` +
      `</div></div>`
    );
  },
  rootStates: () => [],
};
