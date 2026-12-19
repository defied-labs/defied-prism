import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lowerRecipeNative, RECIPE_STATES, type Recipe } from "@defied/prism-style-engine";
import { buildTokensNative } from "@defied/prism-tokens";
import { describe, expect, it } from "vitest";

import { type InheritedText, type NativeRecipe, NATIVE_STATES, resolveRecipe, type ResolveInput } from "../styles";

const tokens = buildTokensNative();
const recipeJson = (name: string) =>
  JSON.parse(readFileSync(join(import.meta.dirname, `../components/${name}/recipe.json`), "utf8")) as Recipe;

// Compile-time contract: the compiler's output is the resolver's input
const switchRecipe: NativeRecipe = lowerRecipeNative(recipeJson("switch"));

const PAGE: InheritedText = { fontSize: 16, lineHeight: 1.2, color: "#000000ff", fontFamily: null, fontWeight: "400", letterSpacing: 0 };

const input = (over: Partial<ResolveInput> = {}): ResolveInput => ({
  variants: {},
  root: new Set(),
  tokens,
  theme: "light",
  inherited: PAGE,
  reducedMotion: false,
  ...over,
});

const sw = (slot: string, over: Partial<ResolveInput> = {}) => resolveRecipe(switchRecipe, { slot }, input(over));

describe("resolveRecipe on Switch (ADR-0001 D8 V3, V5-V7)", () => {
  it.each([
    ["sm", 32, 18, 14, 14],
    ["md", 44, 24, 20, 20],
  ])("V3 %s: track %sx%s dp, thumb %s dp, travel %s dp", (size, trackW, trackH, thumb, travel) => {
    const variants = { size };
    expect(sw("track", { variants }).box).toMatchObject({ width: trackW, height: trackH, padding: 2 });
    expect(sw("thumb", { variants }).box).toMatchObject({ width: thumb, height: thumb, transform: [] });
    expect(sw("thumb", { variants, root: new Set(["checked"]) }).box.transform).toEqual([{ translateX: travel }]);
    expect(sw("root", { variants }).box.gap).toBe(8);
  });

  it("V3: colors come from the theme's tokens, switched at runtime with the same recipe", () => {
    const checked = new Set(["checked"]);
    expect(sw("track").box.backgroundColor).toBe(tokens.themes.light["border-strong"]);
    expect(sw("track", { root: checked }).box.backgroundColor).toBe(tokens.themes.light.primary);
    expect(sw("thumb", { theme: "dark" }).box.backgroundColor).toBe(tokens.themes.dark.bg);
    expect(sw("thumb", { theme: "light" }).box.backgroundColor).toBe(tokens.themes.light.bg);
  });

  it("V5: disabled applies the opacity token; focus-visible draws the ring", () => {
    expect(sw("root", { root: new Set(["disabled"]) }).box.opacity).toBe(tokens.opacity.disabled);
    expect(sw("root").box.opacity).toBeUndefined();
    expect(sw("root", { root: new Set(["focusVisible"]) }).box).toMatchObject({
      outline: { width: 2, style: "solid", color: tokens.themes.light.ring },
      outlineOffset: 2,
    });
  });

  it("V6: text inherits color.fg, the native sans font, the size's font size and leading.tight", () => {
    for (const [size, fontSize] of [["sm", 14], ["md", 16]] as const) {
      const root = sw("root", { variants: { size } });
      expect(root.text).toMatchObject({ color: tokens.themes.light.fg, fontFamily: tokens.font.sans, fontSize, lineHeight: tokens.leading.tight });
      // Slots inherit the root's text through the chain
      expect(sw("track", { inherited: root.text }).text).toEqual(root.text);
    }
  });

  it("V7: transitions run at duration.fast with easing.standard, and snap under reduced motion", () => {
    expect(sw("track").motion.transitions).toEqual([
      { property: "backgroundColor", duration: tokens.duration.fast, easing: tokens.easing.standard, delay: 0 },
    ]);
    expect(sw("thumb", { reducedMotion: true }).motion.transitions).toEqual([
      { property: "transform", duration: 0, easing: tokens.easing.standard, delay: 0 },
    ]);
  });

  it("keeps display keywords for the runtime to map (inline-flex depends on the parent)", () => {
    expect(sw("root").box.display).toBe("inline-flex");
    expect(sw("root").box.flexDirection).toBe("row");
    expect(sw("thumb").box.display).toBe("block");
  });

  it("is pure: same input, equal output, input untouched", () => {
    const given = input({ variants: { size: "sm" }, root: new Set(["checked"]) });
    const snapshot = JSON.stringify({ ...given, root: [...given.root] });
    expect(resolveRecipe(switchRecipe, { slot: "thumb" }, given)).toEqual(resolveRecipe(switchRecipe, { slot: "thumb" }, given));
    expect(JSON.stringify({ ...given, root: [...given.root] })).toBe(snapshot);
  });
});

describe("resolveRecipe rejects what it can't resolve", () => {
  it.each([
    ["an unknown variant value", { variants: { size: "xl" } }, /switch size "xl"/],
    ["an unknown variant dimension", { variants: { tone: "x" } }, /variant dimension of switch "tone"/],
    ["an unknown state", { root: new Set(["pressed"]) }, /state "pressed"/],
    ["a web-only state", { root: new Set(["focusWithin"]) }, /state "focusWithin"/],
    ["an unknown self state", { self: new Set(["even"]) }, /state "even"/],
    ["an unknown theme", { theme: "sepia" }, /theme "sepia"/],
    ["a prototype key as theme", { theme: "constructor" }, /theme "constructor"/],
  ])("%s", (_name, over, message) => {
    expect(() => sw("root", over as Partial<ResolveInput>)).toThrow(message);
  });

  const one = (style: Record<string, unknown>, over: Partial<ResolveInput> = {}) =>
    resolveRecipe(
      { format: 1, name: "probe", variants: {}, defaultVariants: {}, keyframes: {}, rules: [{ target: { slot: "root" }, when: {}, style: style as never }] },
      { slot: "root" },
      input(over),
    );

  it.each([
    ["a missing token", { width: "{space.99}" }, /token "\{space.99\}"/],
    ["a token of the wrong group", { width: "{color.fg}" }, /length "\{color.fg\}"/],
    ["a unitless length", { width: "4" }, /length "4"/],
    ["calc()", { width: "calc(1px + 1rem)" }, /length "calc/],
    ["a named color", { backgroundColor: "red" }, /hex or rgb/],
    ["a non-font fontFamily", { fontFamily: "Inter" }, /fontFamily "Inter"/],
    ["a % font size", { fontSize: "50%" }, /fontSize "50%"/],
    ["a duration in seconds", { transition: [{ property: "opacity", duration: "1s" }] }, /duration "1s"/],
    ["unknown keyframes", { animation: [{ keyframes: "spin", duration: "1ms" }] }, /keyframes "spin"/],
  ])("%s", (_name, style, message) => {
    expect(() => one(style)).toThrow(message);
  });

  it("resolves em against the element's own font size and currentColor against its own color", () => {
    const out = one({ fontSize: "20px", color: "{color.primary}", padding: "0.5em", borderColor: "currentColor", letterSpacing: "0.1em" });
    expect(out.box).toMatchObject({ padding: 10, borderColor: tokens.themes.light.primary });
    expect(out.text.letterSpacing).toBe(2);
  });

  it("resolves structured shadows, animations with CSS defaults, and the placeholder color", () => {
    const recipe: NativeRecipe = {
      format: 1,
      name: "probe",
      variants: {},
      defaultVariants: {},
      keyframes: { spin: tokens.keyframes.spin },
      rules: [
        {
          target: { slot: "root" },
          when: {},
          style: {
            boxShadow: [{ x: "0", y: "1px", blur: "2px", color: "rgb(0 0 0 / 0.5)" }],
            animation: [{ keyframes: "spin", duration: "{duration.slow}", iterations: "infinite" }],
            placeholderColor: "{color.muted-fg}",
          },
        },
      ],
    };
    const out = resolveRecipe(recipe, { slot: "root" }, input());
    expect(out.box.boxShadow).toEqual([{ x: 0, y: 1, blur: 2, spread: 0, color: "#00000080" }]);
    expect(out.motion.animations).toEqual([
      { keyframes: tokens.keyframes.spin, duration: 320, easing: [0.25, 0.1, 0.25, 1], delay: 0, iterations: "infinite", direction: "normal", fill: "none" },
    ]);
    expect(out.placeholderColor).toBe(tokens.themes.light["muted-fg"]);
  });

  it("matches parts only with their part target", () => {
    const recipe: NativeRecipe = {
      format: 1,
      name: "probe",
      variants: {},
      defaultVariants: {},
      keyframes: {},
      rules: [{ target: { slot: "root", part: "icon" }, when: {}, style: { width: "1em" } }],
    };
    expect(resolveRecipe(recipe, { slot: "root" }, input()).box).toEqual({});
    expect(resolveRecipe(recipe, { slot: "root", part: "icon" }, input()).box).toEqual({ width: 16 });
  });
});

describe("NATIVE_STATES", () => {
  it("is every recipe state except the web-only ones, without the underscore", () => {
    const expected = Object.keys(RECIPE_STATES)
      .filter((s) => !["_even", "_focusWithin", "_rtl", "_placeholder"].includes(s))
      .map((s) => s.slice(1))
      .sort();
    expect([...NATIVE_STATES].sort()).toEqual(expected);
  });
});

describe("resolveRecipe: edge cases", () => {
  type Rule = NativeRecipe["rules"][number];
  const recipe = (rules: Rule[], extra: Partial<NativeRecipe> = {}): NativeRecipe => ({
    format: 1,
    name: "probe",
    variants: {},
    defaultVariants: {},
    keyframes: {},
    rules,
    ...extra,
  });
  const rule = (style: Record<string, unknown>, when: Rule["when"] = {}): Rule => ({ target: { slot: "root" }, when, style: style as never });
  const root = (r: NativeRecipe, over: Partial<ResolveInput> = {}) => resolveRecipe(r, { slot: "root" }, input(over));

  it("applies defaultVariants when the template passes none, and the given value over them", () => {
    const r = recipe([rule({ width: "1px" }, { variants: { size: "sm" } }), rule({ width: "2px" }, { variants: { size: "md" } })], {
      variants: { size: ["sm", "md"] },
      defaultVariants: { size: "md" },
    });
    expect(root(r).box.width).toBe(2);
    expect(root(r, { variants: { size: undefined } }).box.width).toBe(2);
    expect(root(r, { variants: { size: "sm" } }).box.width).toBe(1);
  });

  it("lists the text properties the element sets itself, so inherited motion stops there", () => {
    const r = recipe([rule({ color: "#ff0000", width: "1px" }), rule({ fontSize: "20px" }, { self: ["hover"] })]);
    // Inherited values are in text, but only what matched here is own; box properties aren't text
    expect(root(r).ownText).toEqual(["color"]);
    expect(new Set(root(r, { self: new Set(["hover"]) }).ownText)).toEqual(new Set(["color", "fontSize"]));
    expect(root(recipe([rule({ width: "1px" })])).ownText).toEqual([]);
  });

  it("reads a boolean variant like the web's data- attribute: true matches, false selects nothing", () => {
    const r = recipe([rule({ width: "1px" }), rule({ width: "100%" }, { variants: { fullWidth: "true" } })], {
      variants: { fullWidth: ["true"] },
      defaultVariants: {},
    });
    expect(root(r, { variants: { fullWidth: true } }).box.width).toBe("100%");
    expect(root(r, { variants: { fullWidth: false } }).box.width).toBe(1);
    // false also turns off a default, since the web writes no attribute for it
    const on = recipe([rule({ width: "1px" }), rule({ width: "100%" }, { variants: { fullWidth: "true" } })], {
      variants: { fullWidth: ["true"] },
      defaultVariants: { fullWidth: "true" },
    });
    expect(root(on).box.width).toBe("100%");
    expect(root(on, { variants: { fullWidth: false } }).box.width).toBe(1);
    // An unknown dimension is still an error, whatever the value
    expect(() => root(r, { variants: { wide: false } })).toThrow(/variant dimension/);
  });

  it("matches self states against the element's own states only", () => {
    const r = recipe([rule({ opacity: "0.5" }, { self: ["selected"] })]);
    expect(root(r, { root: new Set(["selected"]) }).box.opacity).toBeUndefined();
    expect(root(r, { self: new Set(["selected"]) }).box.opacity).toBe(0.5);
  });

  it("needs every state of a rule, not just one", () => {
    const r = recipe([rule({ opacity: "0.5" }, { root: ["checked", "disabled"] })]);
    expect(root(r, { root: new Set(["checked"]) }).box.opacity).toBeUndefined();
    expect(root(r, { root: new Set(["checked", "disabled"]) }).box.opacity).toBe(0.5);
  });

  it("under reduced motion, zeroes duration tokens like tokens.css: token motion snaps, literal motion runs", () => {
    const r = recipe(
      [
        rule({
          transition: [{ property: "opacity", duration: "{duration.normal}", delay: "{duration.fast}", easing: "linear" }],
          animation: [
            { keyframes: "spin", duration: "{duration.slow}", delay: "{duration.fast}" },
            { keyframes: "spin", duration: "1000ms", delay: "10ms" },
          ],
        }),
      ],
      { keyframes: { spin: tokens.keyframes.spin } },
    );
    const moving = root(r).motion;
    expect(moving.transitions).toEqual([
      { property: "opacity", duration: tokens.duration.normal, delay: tokens.duration.fast, easing: [0, 0, 1, 1] },
    ]);
    expect(moving.animations.map((a) => [a.duration, a.delay])).toEqual([
      [tokens.duration.slow, tokens.duration.fast],
      [1000, 10],
    ]);
    expect(tokens.duration.fast).toBeGreaterThan(0);
    const still = root(r, { reducedMotion: true }).motion;
    expect(still.transitions).toEqual([{ ...moving.transitions[0], duration: 0, delay: 0 }]);
    expect(still.animations).toEqual([
      { ...moving.animations[0], duration: 0, delay: 0 },
      // A literal is the author's choice to keep moving (the web keeps it too)
      moving.animations[1],
    ]);
  });

  it("passes the text keywords through to the inherited text", () => {
    const text = root(recipe([rule({ fontStyle: "italic", textAlign: "center", textTransform: "uppercase", textDecorationLine: "underline" })])).text;
    expect(text).toMatchObject({ fontStyle: "italic", textAlign: "center", textTransform: "uppercase", textDecorationLine: "underline" });
    expect(root(recipe([])).text).toEqual(PAGE);
  });

  it("treats background as backgroundColor: the later of the two wins", () => {
    expect(root(recipe([rule({ background: "{color.muted}" }), rule({ backgroundColor: "{color.primary}" })])).box).toEqual({
      backgroundColor: tokens.themes.light.primary,
    });
    expect(root(recipe([rule({ background: "transparent" })])).box).toEqual({ backgroundColor: "#00000000" });
  });

  it("reads zIndex from the z group, fontWeight from the weight group", () => {
    const out = root(recipe([rule({ zIndex: "{z.modal}", fontWeight: "{weight.semibold}" })]));
    expect(out.box.zIndex).toBe(tokens.z.modal);
    expect(out.text.fontWeight).toBe(tokens.weight.semibold);
    expect(() => root(recipe([rule({ zIndex: "{opacity.disabled}" })]))).toThrow(/number "\{opacity.disabled\}"/);
  });

  it("accepts a raw fontWeight React Native knows, and nothing else", () => {
    for (const weight of ["100", "600", "900"]) expect(root(recipe([rule({ fontWeight: weight })])).text.fontWeight).toBe(weight);
    for (const weight of ["650", "1000", "0", "bold"]) {
      expect(() => root(recipe([rule({ fontWeight: weight })])), weight).toThrow(/fontWeight/);
    }
  });

  it("normalizes -0 and accepts lowercase currentcolor", () => {
    const out = root(recipe([rule({ color: "{color.primary}", marginTop: "-0px", borderColor: "currentcolor" })]));
    expect(Object.is(out.box.marginTop, 0)).toBe(true);
    expect(Object.is(root(recipe([rule({ opacity: "-0" })])).box.opacity, 0)).toBe(true);
    expect(out.box.borderColor).toBe(tokens.themes.light.primary);
  });

  it.each(["{space.constructor}", "{space.__proto__}", "{space.hasOwnProperty}"])("rejects the prototype key %s", (ref) => {
    expect(() => root(recipe([rule({ width: ref })]))).toThrow(/Can't resolve (token|length)/);
  });
});
