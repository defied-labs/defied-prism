/**
 * Button as the browser tests render it: the markup Button.tsx produces (a
 * spinner while loading, a ButtonIcon, a label), the stylesheets of each web
 * target, and the combinations to measure.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { compileRecipeCss, compileRecipeTailwind, type Recipe } from "@defied/prism-style-engine";
import { buildTailwindCss } from "@defied/prism-tokens";

import type { Snapshot } from "./harness";

const read = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, path), "utf8")) as Recipe;
export const recipe = read("../../core/components/button/recipe.json");
/** The recipe before migration (string transition, outline and animation; the border-color shorthand) */
export const before = read("../../style-engine/test/fixtures/button.format1.json");

/** A fixed box instead of text, so layout doesn't depend on installed fonts */
const LABEL = '<span style="display:inline-block;width:40px;height:10px"></span>';
/** harness.ts: 400px viewport, 16px body padding; the theme div is a block */
export const CONTAINER_WIDTH = 400 - 2 * 16;

export const VARIANTS = ["primary", "secondary", "destructive", "outline", "ghost", "link"] as const;
export const SIZES = ["xs", "sm", "md", "lg", "xl"] as const;

export type Part = "root" | "icon" | "spinner";
export const SELECTORS: Record<Part, string> = {
  root: '[data-slot="button"]',
  icon: '[data-slot="button"] [data-part="icon"]',
  spinner: '[data-slot="button"] [data-part="spinner"]',
};

export interface Combination {
  theme: string;
  variant: (typeof VARIANTS)[number];
  size: (typeof SIZES)[number];
  fullWidth: boolean;
  disabled: boolean;
  loading: boolean;
  pointer?: "hover" | "active";
  focusVisible: boolean;
  reducedMotion: boolean;
}

/**
 * The interaction states, including the ones the web gates off (hover and
 * press on a disabled or loading button), loading's focus ring, since
 * loading stays focusable, and disabled while loading.
 */
const STATES: Pick<Combination, "disabled" | "loading" | "pointer" | "focusVisible">[] = [
  { disabled: false, loading: false, focusVisible: false },
  { disabled: false, loading: false, focusVisible: false, pointer: "hover" },
  { disabled: false, loading: false, focusVisible: false, pointer: "active" },
  { disabled: false, loading: false, focusVisible: true },
  { disabled: false, loading: false, focusVisible: true, pointer: "hover" },
  { disabled: true, loading: false, focusVisible: false },
  { disabled: true, loading: false, focusVisible: false, pointer: "active" },
  { disabled: false, loading: true, focusVisible: false },
  { disabled: false, loading: true, focusVisible: false, pointer: "active" },
  { disabled: false, loading: true, focusVisible: true },
  // Both: the web writes data-state="disabled", so the spinner shows on a disabled look
  { disabled: true, loading: true, focusVisible: false },
];

const IDLE = STATES[0]!;
const LOADING = STATES[7]!;

export const combinations: Combination[] = [
  // Every variant in every state, at the default size
  ...["light", "dark"].flatMap((theme) =>
    VARIANTS.flatMap((variant) =>
      STATES.map((s) => ({ theme, variant, size: "md" as const, fullWidth: false, reducedMotion: false, ...s })),
    ),
  ),
  // Every size, inline and full width, with and without the spinner
  ...["light", "dark"].flatMap((theme) =>
    SIZES.flatMap((size) =>
      [false, true].flatMap((fullWidth) =>
        [IDLE, LOADING].map((s) => ({ theme, variant: "primary" as const, size, fullWidth, reducedMotion: false, ...s })),
      ),
    ),
  ),
  // Reduced motion: token transitions snap, the literal spinner keeps turning
  ...(["primary", "link"] as const).flatMap((variant) =>
    [IDLE, LOADING, STATES[1]!].map((s) => ({ theme: "light", variant, size: "md" as const, fullWidth: false, reducedMotion: true, ...s })),
  ),
];

export const label = (c: Combination) =>
  `${c.theme} ${c.variant} ${c.size}${c.fullWidth ? " full-width" : ""}` +
  `${c.disabled ? " disabled" : ""}${c.loading ? " loading" : ""}${c.pointer ? ` ${c.pointer}` : ""}` +
  `${c.focusVisible ? " focus-visible" : ""}${c.reducedMotion ? " reduced-motion" : ""}`;

export type Classes = (c: Combination) => string;
export interface Styling {
  css: string;
  classes: Classes;
}

/** The markup Button.tsx renders for a combination, inside its theme */
export function markup(classes: Classes, c: Combination): string {
  const state = c.disabled ? "disabled" : c.loading ? "loading" : "idle";
  const attributes = [
    'type="button"',
    `data-state="${state}"`,
    'data-slot="button"',
    `data-variant="${c.variant}"`,
    `data-size="${c.size}"`,
    ...(c.fullWidth ? ['data-full-width="true"'] : []),
    ...(c.loading ? ['aria-disabled="true"', 'aria-busy="true"'] : []),
    ...(c.disabled ? ["disabled"] : []),
    `class="${classes(c)}"`,
  ];
  const spinner = c.loading ? '<span data-part="spinner" aria-hidden="true"></span>' : "";
  return (
    `<div class="${c.theme}"><button ${attributes.join(" ")}>` +
    `${spinner}<span data-part="icon" aria-hidden="true"></span>${LABEL}</button></div>`
  );
}

export const snapshot = (styling: Styling, c: Combination): Snapshot => ({
  html: markup(styling.classes, c),
  focusVisible: c.focusVisible,
  reducedMotion: c.reducedMotion,
  pointer: c.pointer,
});

export async function vanilla(r: Recipe): Promise<Styling> {
  const { css, classNames } = compileRecipeCss(r, "vanilla");
  return { css, classes: () => classNames.root! };
}

/** Real Tailwind v4 with its preflight and Prism's theme, building exactly the classes the root uses. */
export async function tailwind(r: Recipe): Promise<Styling> {
  const { slots } = compileRecipeTailwind(r);
  const root = slots.root!;
  const classes: Classes = (c) =>
    [
      root.base,
      root.variants.variant?.[c.variant],
      root.variants.size?.[c.size],
      c.fullWidth ? root.variants.fullWidth?.true : undefined,
    ]
      .filter(Boolean)
      .join(" ");
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, {
    base: import.meta.dirname,
    onDependency() {},
  });
  const all = combinations.map(classes).join(" ").split(/\s+/).filter(Boolean);
  return { css: compiler.build([...new Set(all)]), classes };
}
