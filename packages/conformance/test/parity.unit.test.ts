import type { ResolvedStyle } from "@defied/prism-core";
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
});

describe("expectedCss", () => {
  const style = (box: Record<string, unknown>, over: Partial<ResolvedStyle> = {}): ResolvedStyle => ({
    box,
    text: { fontSize: 16, lineHeight: 1.25, color: "#ff000080", fontFamily: null, fontWeight: "500", letterSpacing: 0 },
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
      track: ["backgroundColor", "opacity"],
      thumb: ["transform"],
    });
  });

  it("knows which computed property checks each declared one", () => {
    expect(comparedAs("padding")).toEqual(["paddingTop"]);
    expect(comparedAs("opacity")).toEqual(["opacity"]);
    expect(comparedAs("fontFamily")).toEqual([]);
  });
});
