/**
 * Switch as the browser tests render it: the markup Switch.tsx produces, the
 * stylesheets of each web target, and the state combinations to measure.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { compileRecipeCss, compileRecipeTailwind, type Recipe } from "@defied/prism-style-engine";
import { buildTailwindCss } from "@defied/prism-tokens";

const read = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, path), "utf8")) as Recipe;
export const recipe = read("../../core/components/switch/recipe.json");
/** The recipe before migration (custom properties, color-mix(), calc()) */
export const before = read("../../style-engine/test/fixtures/switch.format1.json");

/**
 * The label: a fixed box instead of text, so the measured layout (the gap,
 * the root's size) doesn't depend on the fonts the OS has installed.
 */
const LABEL = '<span style="display:inline-block;width:40px;height:10px"></span>';

export type Slot = "root" | "track" | "thumb";
export type Classes = (slot: Slot, size: string) => string;
export interface Styling {
  css: string;
  classes: Classes;
}

export const SELECTORS: Record<Slot, string> = {
  root: '[data-slot="switch"]',
  track: '[data-slot="switch-track"]',
  thumb: '[data-slot="switch-thumb"]',
};

export const combinations = ["light", "dark"].flatMap((theme) =>
  ["sm", "md"].flatMap((size) =>
    [false, true].flatMap((checked) =>
      [false, true].flatMap((disabled) =>
        // A disabled button can't take focus
        (disabled ? [false] : [false, true]).flatMap((focusVisible) =>
          [false, true].map((reducedMotion) => ({ theme, size, checked, disabled, focusVisible, reducedMotion })),
        ),
      ),
    ),
  ),
);
export type Combination = (typeof combinations)[number];

export const label = (c: Combination) =>
  `${c.theme} ${c.size} ${c.checked ? "on" : "off"} ${c.disabled ? "disabled" : "enabled"}` +
  `${c.focusVisible ? " focus-visible" : ""}${c.reducedMotion ? " reduced-motion" : ""}`;

/** The markup Switch.tsx renders for a combination, with each target's class names, inside its theme. */
export function markup(classes: Classes, c: Combination): string {
  const data = `data-size="${c.size}"`;
  return (
    `<div class="${c.theme}">` +
    `<button type="button" role="switch" aria-checked="${c.checked}" data-state="${c.checked ? "checked" : "unchecked"}" ` +
    `data-slot="switch" ${data} class="${classes("root", c.size)}"${c.disabled ? " disabled" : ""}>` +
    `<span data-slot="switch-track" ${data} class="${classes("track", c.size)}">` +
    `<span data-slot="switch-thumb" ${data} class="${classes("thumb", c.size)}"></span></span>${LABEL}</button></div>`
  );
}

export const snapshot = (styling: Styling, c: Combination) => ({
  html: markup(styling.classes, c),
  focusVisible: c.focusVisible,
  reducedMotion: c.reducedMotion,
});

export async function vanilla(r: Recipe): Promise<Styling> {
  const { css, classNames } = compileRecipeCss(r, "vanilla");
  return { css, classes: (slot) => classNames[slot]! };
}

/** Real Tailwind v4 with its preflight and Prism's theme, building exactly the classes the slots use. */
export async function tailwind(r: Recipe): Promise<Styling> {
  const { slots } = compileRecipeTailwind(r);
  const classes: Classes = (slot, size) => [slots[slot]!.base, slots[slot]!.variants.size?.[size] ?? ""].join(" ").trim();
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, {
    base: import.meta.dirname,
    onDependency() {},
  });
  const all = ["sm", "md"].flatMap((size) => (["root", "track", "thumb"] as const).map((s) => classes(s, size)));
  return { css: compiler.build(all.join(" ").split(/\s+/).filter(Boolean)), classes };
}
