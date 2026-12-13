/**
 * Pagination as Pagination.tsx renders it, 10 pages, on page 1 or page 10:
 * a <nav> around a <ul> of items holding the previous control, the pages
 * paginationRange lists (1-5, an ellipsis, 10 on page 1; 1, an ellipsis,
 * 6-10 on page 10) and the next control. The current page carries
 * aria-current="page"; previous is disabled on the first page, next on the
 * last. Two modes, as the template has them:
 *
 * - `link` (getHref): every control is a plain <a> styled only by this
 *   recipe; a disabled previous / next drops its href for role="link"
 *   aria-disabled="true", so `_ariaDisabled` applies and gates `_hoverAny`.
 * - `button` (the default): pages render as Button, previous / next as
 *   IconButton, i.e. <button type="button"> with a real `disabled`, so
 *   `_disabled` (:disabled) applies. Here those <button>s carry ONLY
 *   pagination's classes and data attributes: the template also passes
 *   Button's / IconButton's own recipe classes and data-state / data-variant,
 *   and how those two recipes compose is template work this spec doesn't
 *   cover. It checks that pagination's own rules, on the element they meet in
 *   button mode, resolve natively as the browser cascades them.
 *
 * A page control is never disabled in either mode, so link's `_disabled` and
 * `_ariaDisabled` (shared with previous / next) never apply.
 *
 * States are each control's own: hover through _hoverAny (gated off by
 * aria-disabled only: `:hover:not([aria-disabled="true"])` still matches a
 * :disabled button), keyboard focus (a control without href or disabled isn't
 * a tab stop). The hovered control is marked with `data-pointer` (no style
 * reads it), since one spec hovers several.
 */
import { paginationRange } from "@defied/prism-core/components/pagination";

import { BOX, type Classes, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("pagination");

const COUNT = 10;

type Target = "current" | "link" | "previous" | "next";
type Mode = "link" | "button";

export interface PaginationCombination extends Combination {
  /** getHref (<a>) or the default Button / IconButton (<button>) */
  mode: Mode;
  /** The current page: 1 (previous disabled) or COUNT (next disabled) */
  page: number;
  /** The control the pointer is on, or that has keyboard focus */
  target?: Target;
}

type C = PaginationCombination;
type Where = Pick<C, "mode" | "page">;

interface Control {
  kind: "link" | "previous" | "next";
  /** The page it goes to */
  to: number;
  target?: Target;
  disabled: boolean;
}

/** The controls in document order; `link` is the first page that isn't the current one */
function controls({ page }: Where): Control[] {
  const pages = paginationRange({ page, count: COUNT }).filter((i): i is number => typeof i === "number");
  const other = pages.find((p) => p !== page);
  return [
    { kind: "previous", to: page - 1, target: "previous", disabled: page <= 1 },
    ...pages.map((p): Control => ({ kind: "link", to: p, target: p === page ? "current" : p === other ? "link" : undefined, disabled: false })),
    { kind: "next", to: page + 1, target: "next", disabled: page >= COUNT },
  ];
}

/** Tabs to focus a control: disabled ones (no href, or disabled) aren't tab stops */
function tabs(where: Where, target: Target): number {
  const index = controls(where)
    .filter((c) => !c.disabled)
    .findIndex((c) => c.target === target);
  if (index === -1) throw new Error(`pagination: ${target} isn't focusable on page ${where.page}`);
  return index + 1;
}

type State = Pick<C, "target" | "pointer" | "focusVisible" | "reducedMotion">;
const hover = (target: Target): State => ({ target, pointer: "hover" });
const focus = (where: Where, target: Target, pointer?: "hover"): State => ({ target, focusVisible: tabs(where, target), ...(pointer ? { pointer } : {}) });

/** Page 1: previous disabled; page COUNT: next disabled, previous enabled */
function states(where: Where): State[] {
  const first = where.page === 1;
  if (where.mode === "link" && first)
    return [
      {},
      hover("link"),
      hover("current"),
      // Gated: aria-disabled keeps the resting look
      hover("previous"),
      hover("next"),
      focus(where, "current"),
      focus(where, "link"),
      focus(where, "next"),
      { reducedMotion: true },
      { ...hover("link"), reducedMotion: true },
    ];
  if (where.mode === "link")
    return [{}, hover("previous"), focus(where, "previous"), focus(where, "previous", "hover"), hover("next"), hover("current")];
  if (first)
    return [
      {},
      // Not gated: _hoverAny's :not([aria-disabled]) lets :disabled through
      hover("previous"),
      hover("link"),
      hover("current"),
      hover("next"),
      focus(where, "current"),
      focus(where, "link"),
      focus(where, "next"),
      { ...hover("link"), reducedMotion: true },
    ];
  return [{}, focus(where, "previous", "hover"), hover("next"), focus(where, "current")];
}

const WHERE: Where[] = [
  { mode: "link", page: 1 },
  { mode: "link", page: COUNT },
  { mode: "button", page: 1 },
  { mode: "button", page: COUNT },
];

/** A control's own states, as an RN template would report them */
function own(c: C, target: Target): string[] {
  const control = controls(c).find((x) => x.target === target)!;
  const fixed = [
    ...(target === "current" ? ["current"] : []),
    ...(control.disabled ? [c.mode === "link" ? "ariaDisabled" : "disabled"] : []),
  ];
  const gated = fixed.includes("ariaDisabled");
  return [
    ...fixed,
    ...(c.target === target && c.pointer && !gated ? ["hoverAny"] : []),
    ...(c.target === target && c.focusVisible ? ["focus", "focusVisible"] : []),
  ];
}

const ITEM = '[data-slot="pagination-item"]';
const LINK = '[data-slot="pagination-link"]:not([aria-current])';
const item = (child: string) => ({ selector: `${ITEM}:has(> ${child})`, slot: "item", parent: "list", inFlex: true });
const control = (selector: string, slot: string, parent: string, target: Target) => ({
  selector,
  slot,
  parent,
  inFlex: true,
  self: (c: C) => own(c, target),
});

export const spec: ComponentSpec<C> = {
  name: "pagination",
  recipe,
  elements: {
    root: { selector: '[data-slot="pagination"]', slot: "root", inFlex: false },
    list: { selector: '[data-slot="pagination-list"]', slot: "list", parent: "root", inFlex: false },
    previousItem: item('[data-slot="pagination-previous"]'),
    previous: control('[data-slot="pagination-previous"]', "previous", "previousItem", "previous"),
    currentItem: item('[aria-current="page"]'),
    current: control('[data-slot="pagination-link"][aria-current="page"]', "link", "currentItem", "current"),
    // The first page that isn't current: Page 2 on page 1, Page 1 on page 10
    linkItem: item(LINK),
    link: control(LINK, "link", "linkItem", "link"),
    ellipsisItem: item('[data-slot="pagination-ellipsis"]'),
    ellipsis: { selector: '[data-slot="pagination-ellipsis"]', slot: "ellipsis", parent: "ellipsisItem", inFlex: true },
    nextItem: item('[data-slot="pagination-next"]'),
    next: control('[data-slot="pagination-next"]', "next", "nextItem", "next"),
    // Where the pointer goes: whichever control the combination marks (never measured)
    pointer: { selector: "[data-pointer]", slot: "link", inFlex: true, present: () => false },
  },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { size: "md" }).flatMap((variants) =>
      WHERE.flatMap((where) => states(where).map((s) => ({ theme, variants, ...where, ...s }))),
    ),
  ),
  markup,
  rootStates: () => [],
  pointerTarget: "pointer",
};

function markup(classes: Classes<C>, c: C): string {
  const d = data(c.variants);
  const li = (content: string) => `<li data-slot="pagination-item" ${d} class="${classes("item", c)}">${content}</li>`;
  const render = ({ kind, to, target, disabled }: Control) => {
    const label = kind === "link" ? `Page ${to}` : kind === "previous" ? "Previous page" : "Next page";
    const current = target === "current" ? ' aria-current="page"' : "";
    const pointer = target && c.target === target && c.pointer ? " data-pointer" : "";
    const common = `aria-label="${label}"${current} data-slot="pagination-${kind}" ${d} class="${classes(kind, c)}"${pointer}`;
    if (c.mode === "button") {
      // Button renders a page's content as is; IconButton wraps previous / next's in its icon part
      const content = kind === "link" ? BOX(8) : `<span data-part="icon" aria-hidden="true">${BOX(8)}</span>`;
      return `<button type="button" ${common}${disabled ? " disabled" : ""}>${content}</button>`;
    }
    // Previous / next content is decorative
    const content = kind === "link" ? BOX(8) : `<span aria-hidden="true">${BOX(8)}</span>`;
    // Links can't be disabled: the template drops the href
    return disabled
      ? `<a ${common} role="link" aria-disabled="true">${content}</a>`
      : `<a ${common} href="#${to}">${content}</a>`;
  };
  const all = controls(c);
  const items = paginationRange({ page: c.page, count: COUNT }).map((i) =>
    typeof i === "number"
      ? li(render(all.find((x) => x.kind === "link" && x.to === i)!))
      : li(`<span aria-hidden="true" data-slot="pagination-ellipsis" ${d} class="${classes("ellipsis", c)}">${BOX(8)}</span>`),
  );
  return (
    `<div class="${c.theme}"><nav aria-label="Pagination" data-slot="pagination" ${d} class="${classes("root", c)}">` +
    `<ul data-slot="pagination-list" ${d} class="${classes("list", c)}">` +
    li(render(all[0]!)) +
    items.join("") +
    li(render(all.at(-1)!)) +
    `</ul></nav></div>`
  );
}
