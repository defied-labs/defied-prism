import type { ResolvedAnimation, ResolvedStyle } from "@defied/prism-core";
import { describe, expect, it } from "vitest";

import { comparedAs, declaredProperties, expectedCss, sameValue, visible } from "./parity";

/** The comparison's own oracle: if these drift, parity tests can pass while comparing nothing. */
describe("sameValue", () => {
  it.each([
    ["identical strings", "4px", "4px", true],
    ["different lengths", "4px", "5px", false],
    ["RGB off by one", "rgba(10, 20, 30, 1)", "rgba(11, 20, 30, 1)", false],
    ["alpha within #rrggbbaa quantization", "rgba(0, 0, 0, 0.051)", "rgba(0, 0, 0, 0.05)", true],
    ["alpha off by two steps", "rgba(0, 0, 0, 0.059)", "rgba(0, 0, 0, 0.05)", false],
    ["colors in different structure", "rgba(0, 0, 0, 1) 0px 1px", "rgba(0, 0, 0, 1) 0px 2px", false],
    ["a color against a keyword", "rgba(0, 0, 0, 0)", "none", false],
  ])("%s", (_name, expected, actual, same) => {
    expect(sameValue(expected, actual)).toBe(same);
  });
});

describe("visible", () => {
  it("drops transparent zero-size shadow layers, nothing else", () => {
    const tw = "rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0) 0px 0px 0px 0px, rgba(0, 0, 0, 0.05) 0px 1px 2px 0px";
    expect(visible("boxShadow", tw)).toBe("rgba(0, 0, 0, 0.05) 0px 1px 2px 0px");
    expect(visible("boxShadow", "rgba(0, 0, 0, 0) 0px 0px 0px 0px")).toBe("none");
    // Transparent but offset or blurred: kept, a later comparison decides
    expect(visible("boxShadow", "rgba(0, 0, 0, 0) 0px 1px 0px 0px")).toBe("rgba(0, 0, 0, 0) 0px 1px 0px 0px");
    expect(visible("outlineColor", "rgba(0, 0, 0, 0) 0px 0px 0px 0px")).toBe("rgba(0, 0, 0, 0) 0px 0px 0px 0px");
  });

  it("spells timing keywords as the curves they name, in timing functions only", () => {
    expect(visible("animationTimingFunction", "linear")).toBe("cubic-bezier(0, 0, 1, 1)");
    expect(visible("transitionTimingFunction", "ease, ease-in-out, cubic-bezier(0.2, 0, 0, 1)")).toBe(
      "cubic-bezier(0.25, 0.1, 0.25, 1), cubic-bezier(0.42, 0, 0.58, 1), cubic-bezier(0.2, 0, 0, 1)",
    );
    expect(visible("transitionTimingFunction", "ease-in, ease-out")).toBe("cubic-bezier(0.42, 0, 1, 1), cubic-bezier(0, 0, 0.58, 1)");
    // linear() with stops is a different function, not the keyword
    expect(visible("animationTimingFunction", "linear(0, 1)")).toBe("linear(0, 1)");
    expect(visible("display", "linear")).toBe("linear");
  });
});

describe("expectedCss", () => {
  const style = (box: Record<string, unknown>, over: Partial<ResolvedStyle> = {}): ResolvedStyle => ({
    box,
    text: { fontSize: 16, lineHeight: 1.25, color: "#ff000080", fontFamily: null, fontWeight: "500", letterSpacing: 0 },
    ownText: [],
    motion: { transitions: [], animations: [] },
    ...over,
  });

  it("spells resolved values as computed CSS", () => {
    const out = expectedCss(style({ padding: 2, gap: 8, borderRadius: 4, backgroundColor: "#00000000", transform: [{ translateX: 14 }] }), {
      inFlex: false,
      declared: new Set(),
    });
    expect(out).toMatchObject({
      paddingTop: "2px",
      paddingLeft: "2px",
      rowGap: "8px",
      columnGap: "8px",
      borderBottomRightRadius: "4px",
      backgroundColor: "rgba(0, 0, 0, 0)",
      transform: "matrix(1, 0, 0, 1, 14, 0)",
      color: "rgba(255, 0, 0, 0.502)",
      fontSize: "16px",
      lineHeight: "20px",
      fontWeight: "500",
      letterSpacing: "normal",
      transitionDuration: "0s",
    });
  });

  it("spells logical padding, per-side borders and % widths as computed CSS", () => {
    const out = expectedCss(
      style({ paddingInline: 16, borderStyle: "solid", borderColor: "#00000000", borderRightColor: "#ff0000ff", width: "50%", minHeight: 40 }),
      { inFlex: false, declared: new Set(), container: { width: 368 } },
    );
    expect(out).toMatchObject({
      paddingLeft: "16px",
      paddingRight: "16px",
      borderTopStyle: "solid",
      borderLeftStyle: "solid",
      borderTopColor: "rgba(0, 0, 0, 0)",
      borderRightColor: "rgba(255, 0, 0, 1)",
      borderLeftColor: "rgba(0, 0, 0, 0)",
      width: "184px",
      minHeight: "40px",
    });
    expect(out).not.toHaveProperty("paddingTop");
    expect(() => expectedCss(style({ width: "100%" }), { inFlex: false, declared: new Set() })).toThrow(/needs the containing block's width/);
    const block = expectedCss(style({ paddingBlock: 8 }), { inFlex: false, declared: new Set() });
    expect([block.paddingTop, block.paddingBottom]).toEqual(["8px", "8px"]);
    expect(block).not.toHaveProperty("paddingLeft");
  });

  it("compares textDecorationLine only where it's declared (CSS doesn't inherit the computed value)", () => {
    const text = { fontSize: 16, lineHeight: 1.25, color: "#000000ff", fontFamily: null, fontWeight: "400", letterSpacing: 0, textDecorationLine: "underline" as const };
    expect(expectedCss(style({}, { text }), { inFlex: false, declared: new Set(["textDecorationLine"]) }).textDecorationLine).toBe("underline");
    expect(expectedCss(style({}, { text }), { inFlex: false, declared: new Set() })).not.toHaveProperty("textDecorationLine");
    expect(expectedCss(style({}), { inFlex: false, declared: new Set(["textDecorationLine"]) }).textDecorationLine).toBe("none");
  });

  it("lists no frames for an animation already over (reduced motion's 0ms), as the browser lists none", () => {
    const fade = { keyframes: [{ offset: 0, opacity: 0 }], duration: 0, easing: [0, 0, 1, 1] as ResolvedAnimation["easing"], delay: 0, iterations: 1, direction: "normal" as const, fill: "none" as const };
    const css = (animations: ResolvedAnimation[]) =>
      expectedCss(style({ opacity: 0.5 }, { motion: { transitions: [], animations } }), { inFlex: false, declared: new Set(["animation"]) });
    // Its timing is still listed; its frames aren't
    expect(css([fade])).toMatchObject({ animationDuration: "0s", animationKeyframes: "" });
    expect(css([{ ...fade, fill: "backwards" }]).animationKeyframes).toBe("");
    expect(css([{ ...fade, duration: 150, iterations: 0 }]).animationKeyframes).toBe("");
    // Not over: a fill holding the last frame, a delay still to run, or time left to play
    const frames = "0 opacity 0; 1 opacity 0.5";
    expect(css([{ ...fade, fill: "forwards" }]).animationKeyframes).toBe(frames);
    expect(css([{ ...fade, fill: "both" }]).animationKeyframes).toBe(frames);
    expect(css([{ ...fade, delay: 100 }]).animationKeyframes).toBe(frames);
    expect(css([{ ...fade, duration: 150 }]).animationKeyframes).toBe(frames);
    // Only the over one drops out of a list
    expect(css([{ ...fade, duration: 150 }, fade]).animationKeyframes).toBe(frames);
  });

  it("spells animations as computed CSS, frames as the browser lists them with the implicit ones", () => {
    const spin = { keyframes: [{ offset: 1, transform: [{ rotate: "360deg" }] }], duration: 700, easing: [0, 0, 1, 1] as ResolvedAnimation["easing"], delay: 0, iterations: "infinite" as const, direction: "normal" as const, fill: "none" as const };
    const fade = { ...spin, keyframes: [{ offset: 0, opacity: 0 }], duration: 150, iterations: 1, fill: "both" as const };
    const out = expectedCss(style({ opacity: 0.5 }, { motion: { transitions: [], animations: [spin, fade] } }), { inFlex: false, declared: new Set(["animation"]) });
    expect(out).toMatchObject({
      animationDuration: "0.7s, 0.15s",
      animationTimingFunction: "cubic-bezier(0, 0, 1, 1), cubic-bezier(0, 0, 1, 1)",
      animationDelay: "0s, 0s",
      animationIterationCount: "infinite, 1",
      animationDirection: "normal, normal",
      animationFillMode: "none, both",
      // A missing first or last frame is the element's own value
      animationKeyframes: "0 transform none; 1 transform rotate(360deg) | 0 opacity 0; 1 opacity 0.5",
    });
    // Every field is spelled from the animation, none assumed
    const odd = { ...spin, easing: [0.42, 0, 1, 1] as ResolvedAnimation["easing"], delay: 250, direction: "alternate" as const };
    expect(expectedCss(style({}, { motion: { transitions: [], animations: [odd] } }), { inFlex: false, declared: new Set(["animation"]) })).toMatchObject({
      animationTimingFunction: "cubic-bezier(0.42, 0, 1, 1)",
      animationDelay: "0.25s",
      animationDirection: "alternate",
    });
    // Frames sorted, multi-op transforms in order, a missing opacity is 1
    const wobble = {
      ...spin,
      keyframes: [
        { offset: 1, opacity: 0.2 },
        { offset: 0.5, transform: [{ translateX: 4 }, { scale: 2 }] },
      ],
    };
    expect(expectedCss(style({}, { motion: { transitions: [], animations: [wobble] } }), { inFlex: false, declared: new Set(["animation"]) }).animationKeyframes).toBe(
      "0 opacity 1; 0 transform none; 0.5 transform translateX(4px) scale(2); 1 opacity 0.2; 1 transform none",
    );
    // Declared but not running now: no animation, like animation: none
    expect(expectedCss(style({}), { inFlex: false, declared: new Set(["animation"]) })).toMatchObject({ animationDuration: "0s", animationKeyframes: "" });
    // Not declared: not compared
    expect(expectedCss(style({}), { inFlex: false, declared: new Set() })).not.toHaveProperty("animationDuration");
  });

  it("blockifies inline-flex inside a flex parent only", () => {
    expect(expectedCss(style({ display: "inline-flex" }), { inFlex: true, declared: new Set() }).display).toBe("flex");
    expect(expectedCss(style({ display: "inline-flex" }), { inFlex: false, declared: new Set() }).display).toBe("inline-flex");
  });

  it("expects the CSS initial value for a declared property no rule sets now", () => {
    expect(expectedCss(style({}), { inFlex: false, declared: new Set(["opacity", "transform"]) })).toMatchObject({ opacity: "1", transform: "none" });
    expect(() => expectedCss(style({}), { inFlex: false, declared: new Set(["zIndex"]) })).toThrow(/no CSS initial value for zIndex/);
  });
});

describe("declaredProperties", () => {
  it("reads every element's properties from the authored recipe", () => {
    const declared = declaredProperties({
      base: { display: "flex", _checked: { "slot:track": { background: "x" } }, web: { cursor: "pointer" }, "part:icon": { width: "1px" } },
      slots: { track: { opacity: "1", _placeholder: { color: "x" } } },
      variants: { size: { sm: { fontSize: "1px", _checked: { "slot:thumb": { transform: [] } } } } },
    });
    expect(Object.fromEntries([...declared].map(([k, v]) => [k, [...v].sort()]))).toEqual({
      root: ["display", "fontSize"],
      // A part is its own element
      icon: ["width"],
      track: ["backgroundColor", "opacity"],
      thumb: ["transform"],
    });
  });

  it("knows which computed property checks each declared one", () => {
    expect(comparedAs("padding")).toEqual(["paddingTop"]);
    expect(comparedAs("opacity")).toEqual(["opacity"]);
    expect(comparedAs("fontFamily")).toEqual([]);
    expect(comparedAs("borderColor")).toEqual(["borderTopColor"]);
    expect(comparedAs("animation")).toEqual(["animationDuration", "animationKeyframes"]);
    expect(comparedAs("paddingInline")).toEqual(["paddingLeft"]);
    expect(comparedAs("borderStyle")).toEqual(["borderTopStyle"]);
  });
});
