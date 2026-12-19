import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { transform } from "lightningcss";
import { slotClass, variantData } from "@defied/prism-core";
import { compileRecipeCss, compileRecipeTailwind, type Recipe } from "@defied/prism-style-engine";
import { buildTailwindCss, buildTokensCss } from "@defied/prism-tokens";
import { type Browser, chromium } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The toaster is position: fixed, so a toast wider than the viewport can't be
 * scrolled to: its close button is out of reach. Each toast's item is a grid;
 * with an implicit (auto) column it grew to the toast's 22rem, and the toast's
 * max-width: 100% resolved against that instead of the viewport-capped root.
 * Without a page-wide box-sizing reset (vanilla CSS and CSS Modules, which
 * compile the same rules; Tailwind without preflight), the toast's padding
 * and border were also added to its 22rem.
 *
 * Measured in Chromium with the markup the React template writes, the close
 * button being the real IconButton (ghost, sm).
 */
const read = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, `../../core/components/${name}/recipe.json`), "utf8")) as Recipe;
/** The recipes as the CLI ships them */
const toastRecipe = read("toast");
const iconButtonRecipe = read("icon-button");
const buttonRecipe = read("button");

const POSITIONS = ["top-start", "top-center", "top-end", "bottom-start", "bottom-center", "bottom-end"] as const;
type Position = (typeof POSITIONS)[number];
/** What the template passes each toast slot (status: the default) */
const toastVariants = (position: Position) => ({ position, status: "neutral" });
/** What the template passes the close IconButton */
const CLOSE = { variant: "ghost", size: "sm" };
/** What the template passes the action Button */
const ACTION = { variant: "outline", size: "sm", fullWidth: false };

/** Consumer classes on the Toaster: each name as a vanilla class, and the Tailwind class it stands for */
const CONSUMER_TAILWIND: Record<string, string> = { "offset-end": "me-8", "offset-start": "ms-8" };
const CONSUMER_CSS = ".offset-end { margin-inline-end: 2rem } .offset-start { margin-inline-start: 2rem }";

interface Styling {
  css: string;
  /** A toast slot's classes; `className`: the consumer's, on the root */
  toast: (slot: string, position: Position, className?: string) => string;
  /** The close IconButton's classes, the toast's close slot merged in as its className */
  close: (position: Position) => string;
  /** The action Button's classes, the toast's action slot merged in */
  action: (position: Position) => string;
}

function vanilla(): Styling {
  const toast = compileRecipeCss(toastRecipe, "vanilla");
  const button = compileRecipeCss(iconButtonRecipe, "vanilla");
  const action = compileRecipeCss(buttonRecipe, "vanilla");
  const slot = (s: string) => toast.classNames[s] ?? "";
  return {
    // The toast's rules first: where a button's rule weighs the same, the button's wins,
    // so anything the toast sets on its buttons must outweigh it. A consumer stylesheet
    // last, as an app's own CSS usually is
    css: `${toast.css}\n${button.css}\n${action.css}\n${CONSUMER_CSS}`,
    action: () => `${action.classNames.root} ${slot("action")}`,
    toast: (s, _position, className) => [slot(s), className].filter(Boolean).join(" "),
    close: () => `${button.classNames.root} ${slot("close")}`,
  };
}

/** Real Tailwind v4 and Prism's theme; `preflight: false` leaves out Tailwind's reset (and its border-box) */
async function tailwind(preflight: boolean): Promise<Styling> {
  const toastSlots = compileRecipeTailwind(toastRecipe).slots;
  const buttonSlots = compileRecipeTailwind(iconButtonRecipe).slots;
  const actionSlots = compileRecipeTailwind(buttonRecipe).slots;
  const toast = (slot: string, position: Position, className?: string) =>
    slotClass(toastSlots, slot, toastVariants(position), className && CONSUMER_TAILWIND[className]);
  const close = (position: Position) => slotClass(buttonSlots, "root", CLOSE, toast("close", position));
  const action = (position: Position) => slotClass(actionSlots, "root", ACTION, toast("action", position));
  const entry = preflight
    ? `@import "tailwindcss";`
    : `@layer theme, base, components, utilities;\n@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/utilities.css" layer(utilities);`;
  const compiler = await compile(`${entry}\n${buildTailwindCss()}`, { base: import.meta.dirname, onDependency() {} });
  const consumer = POSITIONS.flatMap((p) => Object.keys(CONSUMER_TAILWIND).map((c) => toast("root", p, c)));
  const all = [...POSITIONS.flatMap((p) => [...Object.keys(toastSlots).map((s) => toast(s, p)), close(p), action(p)]), ...consumer];
  return { css: compiler.build([...new Set(all.join(" ").split(/\s+/).filter(Boolean))]), toast, close, action };
}

/**
 * The stylesheet as a production build ships it: lightningcss lowering for
 * Vite's default targets, as root-slot.web.test.ts does. It rewrites selectors
 * those browsers lack (:dir() becomes a list of :lang()), so a rule can work
 * in development and not in production.
 */
function productionBuild(styling: Styling): Styling {
  const targets = { chrome: 111 << 16, firefox: 114 << 16, safari: (16 << 16) | (4 << 8) };
  return { ...styling, css: transform({ filename: "build.css", code: Buffer.from(styling.css), minify: true, targets }).code.toString() };
}

const attributes = (variants: Parameters<typeof variantData>[0]) =>
  Object.entries(variantData(variants))
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ");

/** The React template's markup: region > item > toast > body (content, action Button) + close IconButton + progress */
const TITLE = "Changes saved";

function markup(styling: Styling, position: Position, className?: string, action?: string, title = TITLE): string {
  const variants = toastVariants(position);
  const slot = (name: string) => `data-slot="toast-${name}" ${attributes(variants)} class="${styling.toast(name, position)}"`;
  // IconButton spreads the slot's props, then sets its own data-* and merges the slot's class into its own
  const close =
    `<button type="button" aria-label="Dismiss" data-state="idle" data-slot="toast-close" ` +
    `${attributes({ ...variants, ...CLOSE })} class="${styling.close(position)}">` +
    `<span data-part="icon" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">` +
    `<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></span></button>`;
  // Button likewise; outline sm, as the template passes it
  const actionButton =
    action === undefined
      ? ""
      : `<button type="button" data-state="idle" data-slot="toast-action" ${attributes({ ...variants, ...ACTION })} ` +
        `class="${styling.action(position)}">${action}</button>`;
  return (
    `<div role="region" aria-label="Notifications" data-slot="toast" ${attributes({ position })} class="${styling.toast("root", position, className)}">` +
    `<div ${slot("item")} data-state="open">` +
    `<div role="status" aria-atomic="true" ${slot("toast")}>` +
    `<div ${slot("body")}><div ${slot("content")}><div ${slot("title")}>${title}</div>` +
    `<div ${slot("description")}>Your profile was updated and will be visible to your team shortly.</div></div>` +
    `${actionButton}</div>${close}` +
    `<div aria-hidden="true" ${slot("progress")} style="animation-duration: 5000ms"></div></div></div></div>`
  );
}

interface Rect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

let browser: Browser | undefined;
/** With classic (space-taking) scrollbars, as on Windows and Linux desktops; headless hides them by default */
let scrollbars: Browser | undefined;
beforeAll(async () => {
  browser = await chromium.launch();
  scrollbars = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
}, 60_000);
afterAll(async () => {
  await browser?.close();
  await scrollbars?.close();
}, 60_000);

/**
 * The toast's, its close button's and its item's boxes once every animation
 * and transition has ended. `close`: the item is then closed, as usePresence
 * does on dismiss, and its exit (the 1fr -> 0fr transition) runs to its end.
 * `dir`: the page's direction; start and end are logical, so they swap sides in rtl.
 */
interface Options {
  close?: boolean;
  dir?: "ltr" | "rtl";
  /** A consumer class on the Toaster (CONSUMER_TAILWIND) */
  className?: string;
  /** Hold the item's slide-in at its first frame instead of finishing it */
  entering?: boolean;
  /** The page's language */
  lang?: string;
  /** The action button's label; none when undefined */
  action?: string;
  /** The root font size, for text zoom (default: the browser's 16px) */
  rootFontSize?: string;
  /** The toast's title (default TITLE) */
  title?: string;
  /** A page taller than the screen, in a browser with classic scrollbars */
  scrollingPage?: boolean;
  /** Scroll the toast's body to its end before measuring */
  scrollBody?: boolean;
}

async function measure(styling: Styling, width: number, position: Position, { close = false, dir = "ltr", className, entering = false, lang = "en", action, rootFontSize, title, scrollingPage = false, scrollBody = false }: Options = {},
) {
  const page = await (scrollingPage ? scrollbars : browser)!.newPage({ viewport: { width, height: 640 }, deviceScaleFactor: 1 });
  try {
    await page.setContent(
      `<!doctype html><html lang="${lang}" dir="${dir}"${rootFontSize ? ` style="font-size:${rootFontSize}"` : ""}><head><style>${buildTokensCss()}</style><style>${styling.css}</style></head>` +
        `<body style="margin:0${scrollingPage ? ";height:3000px" : ""}">${markup(styling, position, className, action, title)}</body></html>`,
    );
    return await page.evaluate(async ({ close, entering, scrollBody }) => {
      const element = (slot: string) => document.querySelector(`[data-slot="toast-${slot}"]`)!;
      const slidingIn = (a: Animation) => entering && a instanceof CSSAnimation && a.animationName === "prism-slide-in";
      const settle = () => {
        for (const animation of document.getAnimations()) {
          if (!slidingIn(animation)) animation.finish();
          else {
            animation.pause();
            animation.currentTime = 0;
          }
        }
      };
      settle();
      const transitions = () => document.getAnimations().filter((a) => a instanceof CSSTransition).length;
      let exit = 0;
      if (close) {
        // usePresence's state, as the template passes it to the item
        element("item").setAttribute("data-state", "closed");
        // Starts the transition from the open layout
        element("item").getBoundingClientRect();
        exit = transitions();
        settle();
      }
      if (scrollBody) element("body").scrollTop = element("body").scrollHeight;
      const rect = (slot: string): Rect => {
        const el = document.querySelector(`[data-slot="toast-${slot}"]`);
        if (!el) return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const style = getComputedStyle(element("toast"));
      const frame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"] as const;
      return {
        toast: rect("toast"),
        close: rect("close"),
        content: rect("content"),
        title: rect("title"),
        action: rect("action"),
        /** Whether a click at the close button's center reaches it */
        closeHit: (() => {
          const r = element("close").getBoundingClientRect();
          return element("close").contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        })(),
        /** Whether the action's label lies within the button's padding box: readable, not cut off */
        labelFits: (() => {
          const button = document.querySelector('[data-slot="toast-action"]');
          if (!button) return true;
          const range = document.createRange();
          range.selectNodeContents(button);
          const text = range.getBoundingClientRect();
          const box = button.getBoundingClientRect();
          const cs = getComputedStyle(button);
          const inner = {
            left: box.left + Number.parseFloat(cs.borderLeftWidth) + Number.parseFloat(cs.paddingLeft),
            right: box.right - Number.parseFloat(cs.borderRightWidth) - Number.parseFloat(cs.paddingRight),
          };
          return text.left >= inner.left - 0.5 && text.right <= inner.right + 0.5;
        })(),
        /** How far the toast's content overflows its box (clipped by overflow: hidden) */
        overflow: element("toast").scrollWidth - element("toast").clientWidth,
        body: rect("body"),
        progress: rect("progress"),
        /** Whether the body's contents scroll (taller than the body) */
        bodyScrolls: element("body").scrollHeight > element("body").clientHeight,
        /** The body's width less a scrollbar, if it shows one */
        bodyClientWidth: element("body").clientWidth,
        /** The title's overflow past its own box */
        titleOverflow: element("title").scrollWidth - element("title").clientWidth,
        /** The page width without a classic scrollbar */
        clientWidth: document.documentElement.clientWidth,
        item: rect("item"),
        /** Transitions the close started */
        exit,
        /** The toast's vertical padding and border: a 0fr row can't take it lower */
        toastFrame: frame.reduce((sum, p) => sum + Number.parseFloat(style[p]), 0),
      };
    }, { close, entering, scrollBody });
  } finally {
    await page.close();
  }
}

/**
 * The desktop layout from before the action could wrap, as offsets from the toast's corner
 * (measured with the earlier recipe). Text widths depend on the font the machine has (no
 * Inter here: Segoe UI on Windows, a Linux sans on CI), so the widths of the text and the
 * action are pinned by the edges and gaps around them, not as numbers.
 */
const DESKTOP_LAYOUT = {
  /** The text starts here */
  content: { left: 17, top: 13 },
  /** Without an action, the text runs up to the gap before the close button */
  contentRightAlone: 291,
  /** The action sits on the text's first line and ends at the gap before the close button */
  action: { top: 13, right: 291, height: 32 },
  /** Between the text and the action */
  gap: 12,
  close: [303, 13, 32, 32] as const,
  /** Below the text */
  paddingBottom: 13,
};
const DESKTOP_LABELS = ["(none)", "Undo", "View details"];

const TARGETS = {
  vanilla: async () => vanilla(),
  tailwind: () => tailwind(true),
  "tailwind without preflight": () => tailwind(false),
  "vanilla, production build": async () => productionBuild(vanilla()),
  "tailwind, production build": async () => productionBuild(await tailwind(true)),
};

describe.each(Object.keys(TARGETS) as (keyof typeof TARGETS)[])("toast in a narrow viewport, %s", (target) => {
  let styling: Styling;
  beforeAll(async () => {
    styling = await TARGETS[target]();
  }, 60_000);

  it.each(POSITIONS)("320px, %s: the toast keeps a 16px margin each side and its close button is on screen", async (position) => {
    const { toast, close } = await measure(styling, 320, position);
    expect(toast.left, "toast left edge").toBeCloseTo(16, 1);
    expect(toast.right, "toast right edge").toBeCloseTo(304, 1);
    expect(toast.width).toBeCloseTo(288, 1);
    // The shipped IconButton (sm), not a stand-in
    expect(close.width, "close button width").toBeCloseTo(32, 1);
    expect(close.left, "close button left edge").toBeGreaterThanOrEqual(toast.left);
    expect(close.right, "close button inside the toast").toBeLessThanOrEqual(toast.right);
  });

  it.each(POSITIONS)("375px, %s: 16px margins on both sides", async (position) => {
    const { toast } = await measure(styling, 375, position);
    expect(toast.left).toBeCloseTo(16, 1);
    expect(toast.right).toBeCloseTo(359, 1);
  });

  it.each(POSITIONS)("1280px, %s: the toast is still 22rem (352px) wide", async (position) => {
    const { toast } = await measure(styling, 1280, position);
    expect(toast.width).toBeCloseTo(352, 1);
  });

  it.each(["bottom-end", "top-center"] as const)("closing an item transitions its row down to the toast's padding and border (%s)", async (position) => {
    const open = await measure(styling, 320, position);
    const closed = await measure(styling, 320, position, { close: true });
    expect(closed.exit, "the close started a transition").toBeGreaterThan(0);
    expect(closed.item.height).toBeLessThan(open.item.height);
    // The exit's fade hides this strip; it was the same before the column fix
    expect(closed.item.height).toBe(closed.toastFrame);
  });

  it.each([
    ["bottom-end", "offset-end", 1232],
    ["top-end", "offset-end", 1232],
    ["bottom-start", "offset-start", 48],
    ["top-start", "offset-start", 48],
  ] as const)("1280px, %s: a consumer's inline margin on the Toaster (%s) still moves it", async (position, className, edge) => {
    const { toast } = await measure(styling, 1280, position, { className });
    expect(className === "offset-end" ? toast.right : toast.left).toBeCloseTo(edge, 1);
  });

  describe("on a right-to-left page", () => {
    it.each(POSITIONS)("320px, %s: the toast keeps a 16px margin each side and its close button is on screen", async (position) => {
      const { toast, close } = await measure(styling, 320, position, { dir: "rtl" });
      expect(toast.left, "toast left edge").toBeCloseTo(16, 1);
      expect(toast.right, "toast right edge").toBeCloseTo(304, 1);
      expect(close.left, "close button inside the toast").toBeGreaterThanOrEqual(toast.left);
      expect(close.right, "close button inside the toast").toBeLessThanOrEqual(toast.right);
    });

    // [left, right] of the 352px toast at 1280px: start is the right edge, end the left, center the middle
    const AT_1280: Record<Position, [number, number]> = {
      "top-start": [912, 1264],
      "top-center": [464, 816],
      "top-end": [16, 368],
      "bottom-start": [912, 1264],
      "bottom-center": [464, 816],
      "bottom-end": [16, 368],
    };
    it.each(POSITIONS)("1280px, %s: the toast sits on its logical side, or centered", async (position) => {
      const { toast } = await measure(styling, 1280, position, { dir: "rtl" });
      expect(toast.left, "toast left edge").toBeCloseTo(AT_1280[position][0], 1);
      expect(toast.right, "toast right edge").toBeCloseTo(AT_1280[position][1], 1);
    });
  });

  /** The screen edge a toast enters from and leaves to: the one its toaster sits on */
  const EDGE: Record<"ltr" | "rtl", Record<Position, "left" | "right" | "top" | "bottom">> = {
    ltr: { "top-start": "left", "top-center": "top", "top-end": "right", "bottom-start": "left", "bottom-center": "bottom", "bottom-end": "right" },
    rtl: { "top-start": "right", "top-center": "top", "top-end": "left", "bottom-start": "right", "bottom-center": "bottom", "bottom-end": "left" },
  };
  /** Wholly past `edge` of a 1280x640 viewport */
  const beyond = (item: Rect, edge: "left" | "right" | "top" | "bottom") =>
    edge === "left" ? item.right <= 0.5 : edge === "right" ? item.left >= 1279.5 : edge === "top" ? item.bottom <= 0.5 : item.top >= 639.5;

  describe.each(["ltr", "rtl"] as const)("motion on a %s page", (dir) => {
    it.each(POSITIONS)("%s: the toast slides in from its toaster's edge", async (position) => {
      const { item } = await measure(styling, 1280, position, { dir, entering: true });
      expect(beyond(item, EDGE[dir][position]), `first frame ${JSON.stringify(item)} past the ${EDGE[dir][position]} edge`).toBe(true);
    });

    // The center ones leave downward or upward as their row collapses, and fade: their exit is vertical in either direction
    it.each(POSITIONS.filter((p) => !p.endsWith("center")))("%s: the toast slides out to its toaster's edge", async (position) => {
      const { item } = await measure(styling, 1280, position, { dir, close: true });
      expect(beyond(item, EDGE[dir][position]), `last frame ${JSON.stringify(item)} past the ${EDGE[dir][position]} edge`).toBe(true);
    });
  });

  // Direction, not language: a lowered :dir(rtl) would have matched lang="he" here
  it.each(["top-start", "top-end"] as const)("%s: a right-to-left language on a left-to-right page doesn't reverse the slide", async (position) => {
    const { item } = await measure(styling, 1280, position, { lang: "he", entering: true });
    expect(beyond(item, EDGE.ltr[position]), `first frame ${JSON.stringify(item)} past the ${EDGE.ltr[position]} edge`).toBe(true);
  });

  describe("with an action", () => {
    // Widest first: one longer than a whole row at 320px
    const LABELS = [
      "Open the notification settings for this workspace",
      "View all notifications in settings",
      "Benachrichtigungen anzeigen",
      "A much longer action label",
      "View details",
      "Undo",
    ];

    describe.each(["ltr", "rtl"] as const)("320px, %s", (dir) => {
      it.each(LABELS)("%s: the text keeps 8rem, the action stays in the toast, the close button is reachable", async (label) => {
        const m = await measure(styling, 320, "bottom-end", { dir, action: label });
        expect(m.toast.left).toBeCloseTo(16, 1);
        expect(m.toast.right).toBeCloseTo(304, 1);
        expect(m.content.width, "text width").toBeGreaterThanOrEqual(128 - 0.5);
        expect(m.overflow, "nothing overflows the toast").toBeLessThanOrEqual(0);
        expect(m.action.left, "action inside the toast").toBeGreaterThanOrEqual(m.toast.left);
        expect(m.action.right, "action inside the toast").toBeLessThanOrEqual(m.toast.right);
        expect(m.close.left).toBeGreaterThanOrEqual(m.toast.left);
        expect(m.close.right).toBeLessThanOrEqual(m.toast.right);
        expect(m.closeHit, "a click on the close button reaches it").toBe(true);
        expect(m.labelFits, "the whole label shows, inside the button's padding").toBe(true);
        // The text and the action stay clear of the close button
        const clear = (r: Rect) => r.top >= m.close.bottom || (dir === "ltr" ? r.right <= m.close.left : r.left >= m.close.right);
        expect(clear(m.content), `text ${JSON.stringify(m.content)} clear of close ${JSON.stringify(m.close)}`).toBe(true);
        expect(clear(m.action), `action ${JSON.stringify(m.action)} clear of close ${JSON.stringify(m.close)}`).toBe(true);
        expect(m.toast.bottom, "the toast is on screen").toBeLessThanOrEqual(640);
      });
    });

    // Not checked here: at this size the description runs taller than the screen, and the
    // fixed toaster can't scroll, with or without an action (a separate, known limit)
    it("320px at 200% text size: a short label still shows whole", async () => {
      const m = await measure(styling, 320, "bottom-end", { action: "View details", rootFontSize: "32px" });
      const seen = JSON.stringify({ toast: m.toast, action: m.action, close: m.close });
      expect(m.labelFits, `label fits: ${seen}`).toBe(true);
      expect(m.overflow, "nothing overflows the toast").toBeLessThanOrEqual(0);
      expect(m.action.right, `action clear of the close button: ${seen}`).toBeLessThanOrEqual(m.close.left);
    });

    it("1280px: a label longer than the row shows whole", async () => {
      const m = await measure(styling, 1280, "bottom-end", { action: LABELS[0] });
      expect(m.labelFits).toBe(true);
      expect(m.action.right).toBeLessThanOrEqual(m.close.left);
    });

    // Measured before the change: action and close in one row beside the text
    it.each(DESKTOP_LABELS)("1280px, %s: the layout is as before", async (label) => {
      const L = DESKTOP_LAYOUT;
      const m = await measure(styling, 1280, "bottom-end", { action: label === "(none)" ? undefined : label });
      const x = (v: number) => v - m.toast.left;
      const y = (v: number) => v - m.toast.top;
      const close = [x(m.close.left), y(m.close.top), m.close.width, m.close.height] as const;
      L.close.forEach((v, i) => expect(close[i], `close [x, y, w, h][${i}]`).toBeCloseTo(v, 1));
      expect(x(m.content.left), "text left").toBeCloseTo(L.content.left, 1);
      expect(y(m.content.top), "text top").toBeCloseTo(L.content.top, 1);
      expect(m.toast.height, "toast ends below the text").toBeCloseTo(y(m.content.bottom) + L.paddingBottom, 1);
      if (label === "(none)") {
        expect(x(m.content.right), "text right").toBeCloseTo(L.contentRightAlone, 1);
        return;
      }
      expect(y(m.action.top), "action top").toBeCloseTo(L.action.top, 1);
      expect(m.action.height, "action height").toBeCloseTo(L.action.height, 1);
      expect(x(m.action.right), "action right").toBeCloseTo(L.action.right, 1);
      expect(m.action.left - m.content.right, "gap between text and action").toBeCloseTo(L.gap, 1);
    });
  });

  describe("long content", () => {
    // At this size the text runs taller than the screen, and the toaster is fixed: it can't scroll
    it.each(["bottom-end", "top-start"] as const)("320px at double text size, %s: the toast fits the screen and its body scrolls", async (position) => {
      const m = await measure(styling, 320, position, { action: "View details", rootFontSize: "32px" });
      const seen = JSON.stringify({ toast: m.toast, body: m.body });
      expect(m.toast.top, `toast top on screen: ${seen}`).toBeGreaterThanOrEqual(-0.5);
      expect(m.toast.bottom, `toast bottom on screen: ${seen}`).toBeLessThanOrEqual(640.5);
      expect(m.bodyScrolls, "the rest of the text and the action scroll into view").toBe(true);
      expect(m.closeHit, `close reachable: ${seen}`).toBe(true);
    });

    it.each(["bottom-end", "top-start"] as const)("320px at double text size, %s: scrolled to its end, the action shows and the close button and progress bar stay put", async (position) => {
      const m = await measure(styling, 320, position, { action: "View details", rootFontSize: "32px", scrollBody: true });
      const seen = JSON.stringify({ toast: m.toast, body: m.body, action: m.action, close: m.close, progress: m.progress });
      expect(m.action.bottom, `action inside the body: ${seen}`).toBeLessThanOrEqual(m.body.bottom + 0.5);
      expect(m.action.top, `action inside the body: ${seen}`).toBeGreaterThanOrEqual(m.body.top - 0.5);
      expect(m.close.top - m.toast.top, `close at the toast's top: ${seen}`).toBeLessThan(m.close.height);
      expect(m.closeHit, `close reachable: ${seen}`).toBe(true);
      expect(m.progress.bottom, `progress at the toast's bottom: ${seen}`).toBeCloseTo(m.toast.bottom - 1, 1);
    });

    it("closing a long toast doesn't re-lay out its text", async () => {
      const open = await measure(styling, 320, "bottom-end", { action: "View details", rootFontSize: "32px" });
      const closed = await measure(styling, 320, "bottom-end", { action: "View details", rootFontSize: "32px", close: true });
      expect(closed.bodyClientWidth).toBe(open.bodyClientWidth);
    });

    it.each([320, 1280])("%ipx: an ordinary toast's body doesn't scroll", async (width) => {
      const m = await measure(styling, width, "bottom-end", { action: "Undo" });
      expect(m.bodyScrolls).toBe(false);
    });

    it.each(["ltr", "rtl"] as const)("320px, %s: an unbroken title wraps inside its box, clear of the buttons", async (dir) => {
      const m = await measure(styling, 320, "bottom-end", { dir, action: "Copy", title: "https://example.com/some/really/long/path/without/breaks/at/all" });
      expect(m.titleOverflow, "title overflow").toBeLessThanOrEqual(0);
      expect(m.overflow, "nothing overflows the toast").toBeLessThanOrEqual(0);
      expect(dir === "ltr" ? m.title.right <= m.close.left : m.title.left >= m.close.right, "title clear of the close button").toBe(true);
    });

    it.each(["bottom-start", "bottom-center", "bottom-end"] as const)("320px beside a classic scrollbar, %s: 16px margins inside the page width", async (position) => {
      const m = await measure(styling, 320, position, { scrollingPage: true });
      expect(m.clientWidth, "the browser shows a classic scrollbar").toBeLessThan(320);
      expect(m.toast.left).toBeCloseTo(16, 1);
      expect(m.toast.right).toBeCloseTo(m.clientWidth - 16, 1);
    });
  });
});
