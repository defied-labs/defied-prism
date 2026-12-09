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
  /** Focus the first focusable element by keyboard (Tab), so :focus-visible matches. */
  focusVisible?: boolean;
  /** Emulate prefers-reduced-motion: reduce. */
  reducedMotion?: boolean;
}

export type Measured = Record<string, Record<string, string>>;

let browser: Browser | undefined;
let page: Page | undefined;

export async function openBrowser(): Promise<void> {
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 400, height: 200 }, deviceScaleFactor: 1 });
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
 * layout doesn't leak in.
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
      `<body style="margin:0;padding:16px">${snapshot.html}</body></html>`,
  );
  if (snapshot.focusVisible) await page.keyboard.press("Tab");
  const raw = await page.evaluate(
    ({ selectors, properties }) => {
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
          return [name, values];
        }),
      );
    },
    { selectors, properties },
  );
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
