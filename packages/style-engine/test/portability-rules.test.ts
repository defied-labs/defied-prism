import { buildTokensCss } from "@defied/prism-tokens";
import { describe, expect, it } from "vitest";

import {
  classifyDeclaration,
  classifyRecipe,
  compileRecipeCss,
  PORTABLE_KEYFRAMES,
  PORTABLE_PROPERTIES,
  type Recipe,
} from "../src/recipe";

/**
 * Value rules of the portable subset (ADR-0001 D1, D2, D4, Contracts §2):
 * a value is portable only where web and React Native agree on it. Each
 * case below was a false "ready" or a crash before these rules existed.
 */
const reason = (property: string, value: unknown) => classifyDeclaration(property, value);
const recipe = (r: Omit<Recipe, "name">) => classifyRecipe({ name: "probe", format: 2, ...r } as Recipe);

describe("portable values", () => {
  it.each([
    ["textAlign", "justify"],
    ["zIndex", "{z.modal}"],
    ["zIndex", "-1"],
    ["outlineOffset", "{focus.ring-offset}"],
    ["borderTopLeftRadius", "{radius.md}"],
    ["maxHeight", "none"],
    ["overflow", "visible"],
    ["pointerEvents", "none"],
    ["letterSpacing", "-0.02em"],
    ["margin", "-1px"],
    ["width", "auto"],
    ["flexBasis", "50%"],
    ["color", "rgb(0 0 0 / 0.05)"],
    ["color", "rgba(0, 0, 0, 0.5)"],
    ["color", "#0000000d"],
    ["fontWeight", "600"],
    ["opacity", "{opacity.disabled}"],
    ["lineHeight", "{leading.tight}"],
    ["fontSize", "{text.sm}"],
    ["fontFamily", "{font.sans}"],
    ["padding", ".5rem"],
    ["width", "1.5em"],
    ["height", " 2rem "],
  ])("%s: %s", (property, value) => {
    expect(reason(property, value)).toBeNull();
  });

  it.each([
    // Keywords React Native lacks or reads differently
    ["textAlign", "start", "textAlign: start"],
    ["alignItems", "start", "alignItems: start"],
    ["justifyContent", "end", "justifyContent: end"],
    ["borderStyle", "none", "borderStyle: none"],
    ["borderTopStyle", "dashed", "native has one borderStyle for all sides"],
    ["flex", "1", "flex shorthand means something else on native; use flexGrow / flexShrink / flexBasis"],
    // %, auto and negatives only where the property takes them
    ["fontSize", "50%", "fontSize doesn't take %"],
    ["borderWidth", "10%", "borderWidth doesn't take %"],
    ["padding", "auto", "padding: auto"],
    ["gap", "auto", "gap: auto"],
    ["padding", "-4px", "padding can't be negative"],
    ["width", "-10px", "width can't be negative"],
    // Number ranges
    ["fontWeight", "450", "fontWeight must be a multiple of 100"],
    ["fontWeight", "1000", "fontWeight above 900"],
    ["fontWeight", "50", "fontWeight below 100"],
    ["zIndex", "1.5", "zIndex must be a multiple of 1"],
    ["lineHeight", "-2", "lineHeight below 0"],
    ["flexGrow", "-1", "flexGrow below 0"],
    ["opacity", "1.5", "opacity above 1"],
    // Colors
    ["color", "#12345", "unsupported color #12345"],
    ["color", "rgb(foo)", "unsupported color rgb(foo)"],
    ["color", "rgb(1,2,3,4,5)", "unsupported color rgb(1,2,3,4,5)"],
    ["color", "rgba(from red r g b / 50%)", "unsupported color rgba(from red r g b / 50%)"],
    ["color", "red", "unsupported color red"],
    ["background", "transparent url(x)", "multi-value shorthand"],
    // Token groups (R8)
    ["width", "{color.primary}", "width can't take a color token"],
    ["color", "{space.4}", "color can't take a space token"],
    ["lineHeight", "{space.2}", "lineHeight can't take a space token"],
    ["fontFamily", "{color.fg}", "fontFamily can't take a color token"],
    ["boxShadow", "{color.primary}", "boxShadow can't take a color token"],
    ["display", "{space.2}", "display: {space.2}"],
    // CSS-only constructs
    ["width", "10vw", "viewport units"],
    ["height", "100svh", "viewport units"],
    ["width", "min-content", "intrinsic sizing keyword"],
    ["width", "clamp(1rem, 2vw, 3rem)", "min()/max()/clamp()"],
    ["width", "initial", "CSS-wide keyword"],
    ["width", "1e3px", "unsupported length 1e3px"],
    ["width", "10PX", "unsupported length 10PX"],
    // Lookups never reach Object.prototype
    ["constructor", "{color.primary}", "web-only property"],
    ["opacity", 0.5, "expected a string value"],
  ])("%s: %s is undecided (%s)", (property, value, why) => {
    expect(reason(property, value)).toBe(why);
  });
});

describe("structured values (D2)", () => {
  it.each([
    ["boxShadow", [{ x: "0", y: "-1px", blur: "2px", spread: "-1px", color: "{color.border}" }]],
    ["transform", [{ translateY: "-0.25rem" }, { rotate: "-45deg" }, { scaleX: 0.5 }]],
    ["transition", [{ property: "backgroundColor", duration: "120ms", easing: [0.2, 0, 0, 1], delay: "{duration.fast}" }]],
    ["transition", [{ property: "width", duration: "{duration.normal}", easing: "linear" }]],
    ["animation", [{ keyframes: "spin", duration: "800ms", easing: "linear", iterations: "infinite" }]],
    ["outline", { width: "2px", style: "dashed", color: "currentColor" }],
  ])("%s %j is portable", (property, value) => {
    expect(reason(property, value)).toBeNull();
  });

  it.each([
    ["outline", { width: "calc(1px)", style: "solid", color: "red" }, "outline.width: calc()"],
    ["boxShadow", [{ x: "var(--x)", y: "0", blur: "0", color: "red" }], "boxShadow[0].x: var()"],
    ["boxShadow", [{ x: "0", y: "0", blur: "0", color: "color-mix(in srgb, red, blue)" }], "boxShadow[0].color: color-mix()"],
    ["boxShadow", [{ x: "0", y: "0", blur: "-2px", color: "red" }], "boxShadow[0].blur: blur can't be negative"],
    ["transform", [{ rotate: "1turn" }], "transform[0].rotate: rotate takes deg, got 1turn"],
    ["transform", [{ translateX: "1px" }, { translateY: "-50%" }], "transform[1].translateY: % translation"],
    ["transform", [{ translateX: "calc(50% - 1px)" }], "transform[0].translateX: calc()"],
    ["transition", [{ property: "cursor", duration: "120ms" }], "transition[0].property: cursor isn't animatable on native"],
    ["transition", [{ property: "boxShadow", duration: "120ms" }], "transition[0].property: boxShadow isn't animatable on native"],
    ["transition", [{ property: "opacity", duration: "0.7s" }], "transition[0].duration: durations are ms or a duration token, got 0.7s"],
    ["transition", [{ property: "opacity", duration: "{easing.standard}" }], "transition[0].duration: duration can't take a easing token"],
    ["transition", [{ property: "opacity", duration: "120ms", easing: "ease-in" }], "transition[0].easing: easing ease-in: use linear, a bezier array or an easing token"],
    ["animation", [{ keyframes: "shimmer", duration: "1s" }], "animation[0].keyframes: keyframes shimmer are web-only"],
    ["animation", [{ keyframes: "spin", duration: "1s", direction: "alternate-reverse" }], "animation[0].duration: durations are ms or a duration token, got 1s"],
    ["animation", [{ keyframes: "spin", duration: "1ms", direction: "alternate-reverse" }], "animation[0].direction: alternate-reverse is web-only"],
  ])("%s %j is undecided (%s)", (property, value, why) => {
    expect(reason(property, value)).toBe(why);
  });

  it.each([
    ["boxShadow", [{ inset: true, x: "0", y: "0", blur: "0", color: "red" }], /unknown field "inset"/],
    ["boxShadow", {}, /boxShadow must be an array/],
    ["transition", {}, /transition must be an array/],
    ["animation", { keyframes: "slide-in" }, /animation must be an array/],
    ["transform", { translateX: "-50%" }, /transform must be an array/],
    ["transform", [{ translateX: "1px", translateY: "-50%" }], /exactly one operation/],
    ["transform", [{ matrix: [1, 0, 0, 1, 0, 0] }], /unknown operation "matrix"/],
    ["transform", [null], /transform\[0\] must be an object/],
    ["animation", [null], /animation\[0\] must be an object/],
  ])("%s %j is malformed and throws", (property, value, message) => {
    expect(() => reason(property, value)).toThrow(message);
  });
});

describe("recipe walk", () => {
  it("only lets color through _placeholder", () => {
    const { undecided } = recipe({ base: { _placeholder: { color: "{color.fg}", fontSize: "{text.sm}" } } });
    expect(undecided).toEqual([
      { slot: "root", origin: "base", path: "_placeholder", property: "fontSize", reason: "only color is portable in _placeholder" },
    ]);
  });

  it("puts slot: in the path of a slot styled from a variant", () => {
    const { undecided } = recipe({
      base: {},
      slots: { track: { _checked: { color: "var(--x)" } } },
      variants: { tone: { loud: { "slot:track": { _checked: { background: "color-mix(in srgb, red, blue)" } } } } },
    });
    expect(undecided).toEqual([
      { slot: "track", origin: "base", path: "_checked", property: "color", reason: "var()" },
      { slot: "track", origin: "tone.loud", path: "slot:track > _checked", property: "background", reason: "color-mix()" },
    ]);
  });

  it("records nested part and state paths", () => {
    const { undecided } = recipe({ base: { "part:icon": { _hover: { width: "calc(1px + 1em)" } } } });
    expect(undecided).toEqual([
      { slot: "root", origin: "base", path: "part:icon > _hover", property: "width", reason: "calc()" },
    ]);
  });

  it("reports a web-only state once and still lists the web block inside it", () => {
    const result = recipe({ base: { _focusWithin: { width: "calc(1px)", web: { cursor: "pointer" } }, _even: { color: "red" } } });
    expect(result.undecided).toEqual([
      { slot: "root", origin: "base", path: "_focusWithin", property: "_focusWithin", reason: "web-only state" },
      { slot: "root", origin: "base", path: "_even", property: "_even", reason: "web-only state" },
    ]);
    expect(result.webOnly).toEqual({ root: ["_focusWithin > cursor"] });
  });

  it("reports _rtl as a web-only state: native has no direction source yet", () => {
    const result = recipe({ base: { _rtl: { "--x": "-1" } } });
    expect(result.undecided).toEqual([{ slot: "root", origin: "base", path: "_rtl", property: "_rtl", reason: "web-only state" }]);
  });

  it("prefixes web-only entries with their variant", () => {
    const result = recipe({
      base: { web: {} },
      slots: { label: {} },
      variants: {
        size: {
          sm: { web: { cursor: "pointer" }, "slot:label": { web: { whiteSpace: "nowrap" } } },
          md: { web: { cursor: "pointer", _hover: { "part:icon": { color: "red" } } } },
        },
      },
    });
    expect(result.webOnly).toEqual({
      root: ["size.sm: cursor", "size.md: cursor", "size.md: _hover > part:icon > color"],
      label: ["size.sm: slot:label > whiteSpace"],
    });
  });

  it.each([
    [{ base: { web: { web: { cursor: "pointer" } } } }, /can't be nested/],
    [{ base: { web: "cursor: pointer" } }, /"web" in base must be an object/],
    [{ base: { _hover: null } }, /State "_hover" in base must be an object/],
    [{ base: { _hover: [] } }, /State "_hover" in base must be an object/],
    [{ base: {}, slots: { track: null } }, /slots.track in recipe "probe" must be an object/],
    [{ base: {}, variants: { size: null } }, /variants.size in recipe "probe" must be an object/],
    [{ base: {}, variants: { size: { sm: [] } } }, /variants.size.sm in recipe "probe" must be an object/],
    [{ base: { _placeholder: { _disabled: { color: "red" } } } }, /"_disabled" can't be nested in _placeholder/],
    [{ base: { _placeholder: { "part:icon": { color: "red" } } } }, /"part:icon" can't be nested in _placeholder/],
    [{ base: { "slot:ghost": {} } }, /slot keys are only allowed/],
    [{ base: { _nope: {} } }, /Unknown state "_nope" in base\. .*Update @defied\/prism-cli, or use a recipe written for this version/],
    [{ base: { native: {} } }, /reserved for a future platform block/],
    [{}, /base in recipe "probe" must be an object/],
  ])("rejects malformed recipe %j", (r, message) => {
    expect(() => recipe(r as Omit<Recipe, "name">)).toThrow(message);
  });

  it("compile rejects null and array blocks too", () => {
    for (const bad of [null, []]) {
      expect(() => compileRecipeCss({ name: "probe", base: { _hover: bad } } as never, "vanilla")).toThrow(
        /State "_hover" in base must be an object/,
      );
    }
  });
});

describe("the property table", () => {
  it("lists camelCase CSS properties only", () => {
    for (const key of Object.keys(PORTABLE_PROPERTIES)) expect(key).toMatch(/^[a-z][a-zA-Z]*$/);
  });

  it("is a reviewed list: adding or removing a property is a visible diff", () => {
    expect(Object.keys(PORTABLE_PROPERTIES).sort()).toMatchSnapshot();
  });

  it("names only keyframes that exist in tokens.css and animate opacity / transform", () => {
    const css = buildTokensCss();
    for (const name of PORTABLE_KEYFRAMES) {
      const body = new RegExp(`@keyframes prism-${name} \\{([\\s\\S]*?)\\n\\}`).exec(css)?.[1];
      expect(body, `prism-${name}`).toBeDefined();
      const properties = [...body!.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(properties.every((p) => p === "opacity" || p === "transform"), `prism-${name}: ${properties}`).toBe(true);
    }
  });
});

describe("second review: values React Native parses differently", () => {
  it.each([
    ["rotate without a unit", "transform", [{ rotate: "0" }], "transform[0].rotate: rotate takes deg, got 0"],
    ["outline style none", "outline", { width: "2px", style: "none", color: "red" }, "outline.style: style: none"],
    ["fractional iterations", "animation", [{ keyframes: "spin", duration: "1ms", iterations: 0.5 }], "animation[0].iterations: fractional iterations are web-only"],
  ])("%s is undecided", (_, property, value, why) => {
    expect(reason(property, value)).toBe(why);
  });

  it.each([
    ["color", "rgb(100%, 0%, 0%)"],
    ["color", "rgb(0 0 0 / 50%)"],
    ["color", "RGB(255, 0, 0)"],
    ["color", "rgb(127.9, 0, 0)"],
  ])("%s: %s is undecided (RN's normalize-colors rejects or rounds it)", (property, value) => {
    expect(reason(property, value)).toBe(`unsupported color ${value}`);
  });

  it("bounds zIndex to RN's 32-bit int", () => {
    expect(reason("zIndex", "3000000000")).toBe("zIndex above 2147483647");
    expect(reason("zIndex", "2147483647")).toBeNull();
  });

  it.each([
    ["direction smuggling a second animation", [{ keyframes: "spin", duration: "1ms", direction: "normal, prism-slide-in 1s" }], /direction must be one of/],
    ["fill smuggling a second animation", [{ keyframes: "spin", duration: "1ms", fill: "both, prism-roll-in 300ms" }], /fill must be one of/],
    ["negative iterations", [{ keyframes: "spin", duration: "1ms", iterations: -1 }], /iterations must be a positive number/],
    ["infinite as a number", [{ keyframes: "spin", duration: "1ms", iterations: Infinity }], /iterations must be a positive number/],
    ["bezier x out of [0, 1]", [{ keyframes: "spin", duration: "1ms", easing: [1.5, 0, 0.5, 1] }], /four bezier numbers/],
    ["NaN in a bezier", [{ keyframes: "spin", duration: "1ms", easing: [0, Number.NaN, 0.5, 1] }], /four bezier numbers/],
  ])("animation with %s throws on every target", (_, value, message) => {
    expect(() => reason("animation", value)).toThrow(message);
  });

  it("rejects non-finite transform numbers (JSON would ship them as null)", () => {
    expect(() => reason("transform", [{ scale: Number.NaN }])).toThrow(/scale must be a number/);
  });
});

describe("combinations web and native resolve differently", () => {
  const reasons = (r: Omit<Recipe, "name">) => recipe(r).undecided.map((u) => `${u.origin}|${u.path}|${u.property}: ${u.reason}`);
  const box = { display: "flex", borderStyle: "solid" };

  it.each([
    ["shorthand after longhand in one block", { base: { ...box, borderTopWidth: "4px", borderWidth: "1px" } }, ["base||borderTopWidth: borderTopWidth under a later borderWidth: web applies borderWidth, native keeps borderTopWidth"]],
    ["shorthand in a variant over a base longhand", { base: { ...box, paddingTop: "4px" }, variants: { size: { sm: { padding: "8px" } } } }, ["base||paddingTop: paddingTop under a later padding: web applies padding, native keeps paddingTop"]],
    ["shorthand in a state over a base longhand", { base: { ...box, rowGap: "4px", _open: { gap: "8px" } } }, ["base||rowGap: rowGap under a later gap: web applies gap, native keeps rowGap"]],
    ["flex container props without display: flex", { base: { gap: "{space.2}", alignItems: "center" } }, ["base||gap: needs display: flex on this element: web lays it out as a block", "base||alignItems: needs display: flex on this element: web lays it out as a block"]],
    ["flex only in another state", { base: { flexDirection: "column", _open: { display: "flex" } } }, ["base||flexDirection: needs display: flex on this element: web lays it out as a block"]],
    ["border width without a style", { base: { borderWidth: "1px" } }, ["base||borderWidth: needs borderStyle: web draws no border without one, native draws solid"]],
    ["shorthand in a state over a later base longhand", { base: { ...box, _open: { gap: "8px" }, rowGap: "4px" } }, ["base||rowGap: rowGap under a later gap: web applies gap, native keeps rowGap"]],
    ["auto under a none root", { base: { pointerEvents: "none" }, slots: { action: { pointerEvents: "auto" } } }, ["base||pointerEvents: pointerEvents auto under a none root: native blocks the whole subtree"]],
    ["a side width without any style", { base: { borderTopWidth: "1px" } }, ["base||borderTopWidth: needs borderStyle: web draws no border without one, native draws solid"]],
    ["a physical side over a logical one", { base: { paddingInlineStart: "8px", _ariaDisabled: { paddingLeft: "4px" } } }, ["base||paddingInlineStart: paddingInlineStart under a later paddingLeft: web applies paddingLeft, native keeps paddingInlineStart"]],
    ["a physical inset over a logical one", { base: { position: "absolute", insetInlineStart: "0", _open: { left: "4px" } } }, ["base||insetInlineStart: insetInlineStart under a later left: web applies left, native keeps insetInlineStart"]],
    [
      // Equal specificity (0,4,0): the root -> slot rule is in @scope, which wins the tie whatever the order
      "a scoped shorthand tying a variant's slot longhand",
      { base: {}, slots: { track: {} }, variants: { size: { sm: { _checked: { "slot:track": { padding: "4px" } }, "slot:track": { _open: { _selected: { paddingTop: "8px" } } } } } } },
      ["size.sm|slot:track > _open > _selected|paddingTop: paddingTop under a later padding: web applies padding, native keeps paddingTop"],
    ],
  ])("flags %s", (_, r, expected) => {
    expect(reasons(r as Omit<Recipe, "name">)).toEqual(expected);
  });

  it.each([
    ["longhand after shorthand", { base: { ...box, borderWidth: "1px", borderTopWidth: "4px" } }],
    ["longhand in a variant over a base shorthand", { base: { ...box, padding: "8px" }, variants: { size: { sm: { paddingTop: "4px" } } } }],
    ["shorthand and longhand in exclusive values of one dimension", { base: box, variants: { size: { sm: { paddingTop: "4px" }, md: { padding: "8px" } } } }],
    ["a later shorthand on a different element (a part)", { base: { ...box, paddingTop: "4px", "part:icon": { padding: "8px" } } }],
    ["flex set in the same state", { base: { _vertical: { display: "flex", flexDirection: "column" } } }],
    ["flex set in base for a variant's props", { base: { display: "flex" }, variants: { dir: { col: { flexDirection: "column" } } } }],
    ["a base shorthand under a more specific state longhand", { base: { ...box, _open: { rowGap: "4px" }, gap: "8px" } }],
    ["a side width under the all-sides style", { base: { display: "flex", borderStyle: "solid", borderTopWidth: "1px" } }],
    ["a zero border without a style", { base: { borderWidth: "0" } }],
    ["a logical side over a physical one", { base: { paddingLeft: "4px", _ariaDisabled: { paddingInlineStart: "8px" } } }],
    ["none root, children left alone", { base: { pointerEvents: "none" }, slots: { action: { color: "{color.fg}" } } }],
  ])("leaves %s alone", (_, r) => {
    expect(recipe(r as Omit<Recipe, "name">)).toMatchObject({ native: "unverified", undecided: [] });
  });

  it("is ready only once a parity test passed", () => {
    const clean = { name: "probe", base: { display: "flex" } } as Recipe;
    expect(classifyRecipe(clean).native).toBe("unverified");
    expect(classifyRecipe(clean, { parity: true }).native).toBe("ready");
    expect(classifyRecipe({ ...clean, base: { cursor: "pointer" } }, { parity: true }).native).toBe("blocked");
  });
});
