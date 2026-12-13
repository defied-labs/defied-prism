/**
 * Breadcrumb as Breadcrumb.tsx renders it, collapsed (maxItems 2 of three
 * items): a <nav> around an <ol>; a link item, the ellipsis button item and
 * the current page item, with a separator <li> between each. Every slot
 * carries the size as data-*.
 *
 * States are the link's and the ellipsis's own: the link hovers through
 * _hoverAny (any element), the ellipsis through _hover (an enabled button);
 * each is focused by keyboard, the link first in tab order. The hovered
 * element is marked with `data-pointer` (no style reads it), since one spec
 * hovers both.
 */
import { BOX, type Classes, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("breadcrumb");

export interface BreadcrumbCombination extends Combination {
  /** What the pointer is on, or what has keyboard focus */
  target?: "link" | "ellipsis";
}

type C = BreadcrumbCombination;

const on = (c: C, target: C["target"]) => c.target === target;
/** A focused or hovered instance's own states, as an RN template would report them */
const own = (c: C, target: C["target"], hover: string) => [
  ...(on(c, target) && c.pointer ? [hover] : []),
  ...(on(c, target) && c.focusVisible ? ["focus", "focusVisible"] : []),
];

const STATES: Pick<C, "target" | "pointer" | "focusVisible" | "reducedMotion">[] = [
  {},
  { target: "link", pointer: "hover" },
  { target: "link", focusVisible: 1 },
  { target: "ellipsis", pointer: "hover" },
  // The link is the first tab stop
  { target: "ellipsis", focusVisible: 2 },
  { reducedMotion: true },
  { target: "link", pointer: "hover", reducedMotion: true },
];

export const spec: ComponentSpec<C> = {
  name: "breadcrumb",
  recipe,
  elements: {
    root: { selector: '[data-slot="breadcrumb"]', slot: "root", inFlex: false },
    list: { selector: '[data-slot="breadcrumb-list"]', slot: "list", parent: "root", inFlex: false },
    item: { selector: '[data-slot="breadcrumb-item"]:nth-child(1)', slot: "item", parent: "list", inFlex: true },
    link: {
      selector: '[data-slot="breadcrumb-link"]',
      slot: "link",
      parent: "item",
      inFlex: true,
      self: (c) => own(c, "link", "hoverAny"),
    },
    separator: { selector: '[data-slot="breadcrumb-separator"]', slot: "separator", parent: "list", inFlex: true },
    ellipsisItem: { selector: '[data-slot="breadcrumb-item"]:nth-child(3)', slot: "item", parent: "list", inFlex: true },
    ellipsis: {
      selector: '[data-slot="breadcrumb-ellipsis"]',
      slot: "ellipsis",
      parent: "ellipsisItem",
      inFlex: true,
      self: (c) => own(c, "ellipsis", "hover"),
    },
    pageItem: { selector: '[data-slot="breadcrumb-item"]:nth-child(5)', slot: "item", parent: "list", inFlex: true },
    page: { selector: '[data-slot="breadcrumb-page"]', slot: "page", parent: "pageItem", inFlex: true },
    // Not a rendered element: the runner's pointerTarget names an element of
    // this map and hovers its selector, and one spec hovers both the link and
    // the ellipsis, so this entry is the selector of whichever one the
    // combination marks with data-pointer. present: false keeps it out of
    // measuring, resolving and the coverage check (the link and the ellipsis
    // are measured as themselves); its slot only satisfies ElementSpec.
    pointer: { selector: "[data-pointer]", slot: "link", inFlex: true, present: () => false },
  },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { size: "md" }).flatMap((variants) => STATES.map((s) => ({ theme, variants, ...s }))),
  ),
  markup,
  rootStates: () => [],
  pointerTarget: "pointer",
};

function markup(classes: Classes<C>, c: C): string {
  const d = data(c.variants);
  const pointer = (target: C["target"]) => (on(c, target) && c.pointer ? " data-pointer" : "");
  const item = (content: string) => `<li data-slot="breadcrumb-item" ${d} class="${classes("item", c)}">${content}</li>`;
  const separator = `<li aria-hidden="true" data-slot="breadcrumb-separator" ${d} class="${classes("separator", c)}">/</li>`;
  return (
    `<div class="${c.theme}"><nav aria-label="Breadcrumb" data-slot="breadcrumb" ${d} class="${classes("root", c)}">` +
    `<ol data-slot="breadcrumb-list" ${d} class="${classes("list", c)}">` +
    item(`<a href="#" data-slot="breadcrumb-link" ${d} class="${classes("link", c)}"${pointer("link")}>${BOX()}</a>`) +
    separator +
    item(
      `<button type="button" aria-label="Show 1 more" data-slot="breadcrumb-ellipsis" ${d} class="${classes("ellipsis", c)}"${pointer("ellipsis")}>` +
        `<span aria-hidden="true">…</span></button>`,
    ) +
    separator +
    item(`<span aria-current="page" data-slot="breadcrumb-page" ${d} class="${classes("page", c)}">${BOX()}</span>`) +
    `</ol></nav></div>`
  );
}
