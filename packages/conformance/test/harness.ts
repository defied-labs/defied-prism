/**
 * Real-browser computed styles (ADR-0001 D8 V2 / V9). jsdom computes neither
 * layout nor transforms nor color-mix(), so web parity is measured in
 * Chromium: the page gets tokens.css plus a recipe's compiled CSS, renders
 * one markup snapshot, and reports the computed value of each property and
 * the box of each element.
 *
 * Values are normalized so that a change of mechanism with the same visual
 * result compares equal: every color becomes `rgba(r, g, b, a)` with 0-255
 * channels (color-mix() serializes as `color(srgb …)`, a hex as `rgb(…)`),
 * and an identity transform is `none` whether it was written or computed.
 */
import { buildTokensCss } from "@defied/prism-tokens";
import { type Browser, chromium, type Page } from "playwright";

export interface Snapshot {
  /** HTML for the component; one element per selector must exist. */
  html: string;
  /**
   * Focus by keyboard, so :focus-visible matches: `true` tabs once (the first
   * focusable element), a number tabs that many times.
   */
  focusVisible?: boolean | number;
  /** Emulate prefers-reduced-motion: reduce. */
  reducedMotion?: boolean;
  /** Put the mouse over the pointer target ("hover"), and press its button ("active"). */
  pointer?: "hover" | "active";
  /** The selector the pointer goes to; the first selector's element by default. */
  pointerTarget?: string;
}

export type Measured = Record<string, Record<string, string>>;

let browser: Browser | undefined;
let page: Page | undefined;

export async function openBrowser(): Promise<void> {
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 400, height: 200 }, deviceScaleFactor: 1 });
  // Freeze animation time for the page's life. A measurement must not depend
  // on how long the page took: a finite, unfilled animation (a radio's
  // fade-in) would otherwise end while page.hover() waits for actionability,
  // drop out of getAnimations() and read as no keyframes, under load only.
  // Rate 0 stops time without touching any computed style; read() still
  // finishes transitions and rewinds animations explicitly.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
}

export async function closeBrowser(): Promise<void> {
  await browser?.close();
  browser = undefined;
  page = undefined;
}

/**
 * Renders `snapshot` with `css` and returns, for each selector, the computed
 * `properties` (camelCase names; "all" for every standard longhand the
 * browser computes, kebab-case, custom properties left out) plus `box`: the painted `x y width height`
 * (transforms included) relative to the first selector's element, so page
 * layout doesn't leak in, `animationKeyframes` (see `read`) and
 * `placeholderColor`, the color of the element's ::placeholder.
 */
export async function measure(
  css: string,
  snapshot: Snapshot,
  selectors: Record<string, string>,
  properties: readonly string[] | "all",
): Promise<Measured> {
  if (!page) throw new Error("openBrowser() first");
  await page.emulateMedia({ reducedMotion: snapshot.reducedMotion ? "reduce" : "no-preference" });
  await page.setContent(
    `<!doctype html><html><head><style>${buildTokensCss()}</style><style>${css}</style></head>` +
      // What the parity suites tell the resolver the page gives (PAGE_TEXT). The
      // size and weight match no token, so a recipe that loses its own still differs
      `<body style="margin:0;padding:16px;line-height:1.2;font-size:13px;font-weight:300">${snapshot.html}</body></html>`,
  );
  const tabs = snapshot.focusVisible === true ? 1 : snapshot.focusVisible || 0;
  for (let i = 0; i < tabs; i++) await page.keyboard.press("Tab");
  try {
    if (snapshot.pointer) {
      await page.hover(snapshot.pointerTarget ?? Object.values(selectors)[0]!);
      if (snapshot.pointer === "active") await page.mouse.down();
    }
    return normalizeAll(await read(page, selectors, properties));
  } finally {
    // The mouse outlives the page content: park it, released, outside every element
    if (snapshot.pointer) {
      await page.mouse.up();
      await page.mouse.move(0, 0);
    }
  }
}

/**
 * The computed values, once state changes have settled: transitions are
 * finished (a hover would otherwise read mid-fade) and running animations
 * are held at their start, so two renders compare equal whenever they took.
 * "animationKeyframes" reads the element's CSS animations from the browser,
 * as "<offset> <property> <value>" frames ("|" between animations).
 */
function read(page: Page, selectors: Record<string, string>, properties: readonly string[] | "all") {
  return page.evaluate(
    ({ selectors, properties }) => {
      for (const animation of document.getAnimations()) {
        if (animation instanceof CSSTransition) animation.finish();
        else {
          animation.pause();
          animation.currentTime = 0;
        }
      }
      const keyframes = (el: Element) =>
        el
          .getAnimations()
          .filter((a) => a instanceof CSSAnimation)
          .map((a) =>
            (a.effect as KeyframeEffect)
              .getKeyframes()
              .flatMap((k) =>
                Object.entries(k)
                  .filter(([p]) => !["offset", "computedOffset", "easing", "composite"].includes(p))
                  .sort(([a], [b]) => (a < b ? -1 : 1))
                  .map(([p, v]) => `${k.offset} ${p} ${v}`),
              )
              .join("; "),
          )
          .join(" | ");
      const kebab = (p: string) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      const elements = Object.entries(selectors).map(([name, selector]) => {
        const el = document.querySelector(selector);
        if (!el) throw new Error(`no element for ${name}: ${selector}`);
        return [name, el] as const;
      });
      const origin = elements[0]![1].getBoundingClientRect();
      return Object.fromEntries(
        elements.map(([name, el]) => {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const names = properties === "all" ? [...style].filter((p) => !p.startsWith("--")) : properties.map(kebab);
          const keys = properties === "all" ? names : properties;
          const values: Record<string, string> = Object.fromEntries(
            names.map((p, i) => [keys[i]!, style.getPropertyValue(p)]),
          );
          // The painted box (transforms included), relative to the first element.
          values.box = `${rect.x - origin.x} ${rect.y - origin.y} ${rect.width} ${rect.height}`;
          values.animationKeyframes = keyframes(el);
          values.placeholderColor = getComputedStyle(el, "::placeholder").color;
          return [name, values];
        }),
      );
    },
    { selectors, properties },
  );
}

function normalizeAll(raw: Record<string, Record<string, string>>): Measured {
  return Object.fromEntries(
    Object.entries(raw).map(([name, values]) => [
      name,
      Object.fromEntries(Object.entries(values).map(([p, v]) => [p, normalize(v)])),
    ]),
  );
}

const IDENTITY = "matrix(1, 0, 0, 1, 0, 0)";

function channel(value: string, scale: number): number {
  return value.endsWith("%") ? (Number.parseFloat(value) / 100) * 255 : Number.parseFloat(value) * scale;
}

/** One color: rgb()/rgba() or color(srgb …) -> rgba(r, g, b, a). */
function color(match: string): string {
  const srgb = /^color\(srgb\s+([^)]+)\)$/.exec(match);
  const rgb = /^rgba?\(([^)]+)\)$/.exec(match);
  const parts = (srgb?.[1] ?? rgb?.[1])!.split(/[\s,/]+/).filter(Boolean);
  const scale = srgb ? 255 : 1;
  const [r, g, b] = parts.slice(0, 3).map((p) => Math.round(channel(p, scale)));
  const a = parts[3] === undefined ? 1 : Number(Number.parseFloat(parts[3]).toFixed(3));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function normalize(value: string): string {
  const v = value.trim();
  if (v === IDENTITY) return "none";
  return v.replace(/color\(srgb [^)]+\)|rgba?\([^)]+\)/g, color);
}
