import { describe, expect, it } from "vitest";

import {
  buildTokensCss,
  buildTokensNative,
  NATIVE_KEYFRAMES,
  scales,
  themes,
  toBezier,
  toDp,
  toMs,
  toNativeColor,
  toShadow,
  NATIVE_FONTS,
} from "../src";

const native = buildTokensNative();

describe("tokens.native.json", () => {
  it("covers every token group and every token", () => {
    for (const [group, values] of Object.entries(scales)) {
      expect(Object.keys(native[group as keyof typeof scales]), group).toEqual(Object.keys(values));
    }
    for (const theme of Object.keys(themes) as (keyof typeof themes)[]) {
      expect(Object.keys(native.themes[theme])).toEqual(Object.keys(themes[theme]));
    }
  });

  it("is plain JSON: survives a round trip unchanged", () => {
    expect(JSON.parse(JSON.stringify(native))).toEqual(native);
  });

  it("normalizes the shipped values", () => {
    expect(native.space["4"]).toBe(16);
    expect(native.space["0-5"]).toBe(2);
    expect(native.space["0"]).toBe(0);
    expect(native.radius.full).toBe(9999);
    expect(native.text.sm).toBe(14);
    expect(native.focus["ring-width"]).toBe(2);
    expect(native.leading.normal).toBe(1.5);
    expect(native.weight.semibold).toBe("600");
    expect(native.opacity.disabled).toBe(0.5);
    expect(native.z.tooltip).toBe(1200);
    expect(native.duration.normal).toBe(200);
    expect(native.easing.standard).toEqual([0.2, 0, 0, 1]);
    expect(native.font).toEqual({ sans: null, mono: null });
    expect(native.themes.light.primary).toBe("#1db6a5ff");
    expect(native.themes.light.overlay).toBe("#09090b80");
    expect(native.themes.dark.overlay).toBe("#000000b3");
    expect(native.shadow.md).toEqual([
      { x: 0, y: 4, blur: 6, spread: -1, color: "#0000001a" },
      { x: 0, y: 2, blur: 4, spread: -2, color: "#0000001a" },
    ]);
  });

  it("writes every color as lowercase #rrggbbaa", () => {
    for (const colors of Object.values(native.themes)) {
      for (const color of Object.values(colors)) expect(color).toMatch(/^#[0-9a-f]{8}$/);
    }
  });
});

describe("normalizers", () => {
  it.each([
    ["0", 0],
    ["1rem", 16],
    ["0.375rem", 6],
    ["-1px", -1],
    ["9999px", 9999],
  ])("dp: %s -> %s", (value, dp) => expect(toDp("t", value)).toBe(dp));

  it.each([
    ["#fff", "#ffffffff"],
    ["#ABCDEF", "#abcdefff"],
    ["#0008", "#00000088"],
    ["#11223344", "#11223344"],
    ["rgb(9 9 11 / 0.5)", "#09090b80"],
    ["rgba(255, 0, 0, 0.25)", "#ff000040"],
    ["rgb(0 0 0 / 50%)", "#00000080"],
    ["rgb(1 2 3)", "#010203ff"],
  ])("color: %s -> %s", (value, color) => expect(toNativeColor("t", value)).toBe(color));

  it("durations and easings", () => {
    expect(toMs("t", "120ms")).toBe(120);
    expect(toMs("t", "0.2s")).toBe(200);
    expect(toBezier("t", "linear")).toEqual([0, 0, 1, 1]);
    expect(toBezier("t", "cubic-bezier(0.05, 0.7, 0.1, 1)")).toEqual([0.05, 0.7, 0.1, 1]);
  });

  it("splits shadow layers on commas outside parentheses", () => {
    expect(toShadow("t", "0 1px 2px 0 rgb(0, 0, 0, 0.05), 1px 0 0 0 #fff")).toEqual([
      { x: 0, y: 1, blur: 2, spread: 0, color: "#0000000d" },
      { x: 1, y: 0, blur: 0, spread: 0, color: "#ffffffff" },
    ]);
  });

  it.each([
    ["dp", () => toDp("space.x", "1em"), /space\.x "1em".*0, px or rem/],
    ["unitless non-zero length", () => toDp("t", "4"), /0, px or rem/],
    ["calc", () => toDp("t", "calc(1rem + 2px)"), /0, px or rem/],
    ["named color", () => toNativeColor("t", "red"), /hex or rgb\(\)/],
    ["oklch", () => toNativeColor("t", "oklch(0.7 0.1 180)"), /hex or rgb\(\)/],
    ["5-digit hex", () => toNativeColor("t", "#12345"), /hex or rgb\(\)/],
    ["channel over 255", () => toNativeColor("t", "rgb(256 0 0)"), /0-255/],
    ["alpha over 1", () => toNativeColor("t", "rgb(0 0 0 / 1.5)"), /alpha 0-1/],
    ["var()", () => toNativeColor("t", "var(--x)"), /hex or rgb\(\)/],
    ["duration without unit", () => toMs("t", "200"), /ms or s/],
    ["named easing", () => toBezier("t", "ease-in-out"), /linear or cubic-bezier/],
    ["bezier x out of range", () => toBezier("t", "cubic-bezier(1.2, 0, 0, 1)"), /\[0, 1\]/],
    ["three bezier points", () => toBezier("t", "cubic-bezier(0, 0, 1)"), /cubic-bezier/],
    ["inset shadow", () => toShadow("t", "inset 0 1px 2px 0 #000"), /x y blur spread color/],
    ["shadow without spread", () => toShadow("t", "0 1px 2px #000"), /x y blur spread color/],
    ["negative blur", () => toShadow("t", "0 1px -2px 0 #000"), /non-negative blur/],
    // second review: CSS rejects these, so web would drop the value while native rendered it
    ["mixed rgb separators", () => toNativeColor("t", "rgb(1,2 3)"), /hex or rgb\(\)/],
    ["comma alpha in space syntax", () => toNativeColor("t", "rgb(1 2 3, 0.5)"), /hex or rgb\(\)/],
    ["slash alpha in comma syntax", () => toNativeColor("t", "rgb(1, 2, 3 / 0.5)"), /hex or rgb\(\)/],
    ["repeated separators", () => toNativeColor("t", "rgb(1  , ,  2 3)"), /hex or rgb\(\)/],
    ["empty bezier point", () => toBezier("t", "cubic-bezier( , 0, 1, 1)"), /cubic-bezier/],
    ["hex bezier point", () => toBezier("t", "cubic-bezier(0, 0x10, 1, 1)"), /cubic-bezier/],
    ["exponent bezier point", () => toBezier("t", "cubic-bezier(0, 1e0, 1, 1)"), /cubic-bezier/],
  ])("rejects %s", (_name, run, message) => expect(run).toThrow(message));

  it("writes -0 as 0 (JSON has no negative zero)", () => {
    expect(Object.is(toDp("t", "-0px"), 0)).toBe(true);
    expect(Object.is(toDp("t", "-0"), 0)).toBe(true);
  });
});

describe("whole-build rules (checked through the shipped scales)", () => {
  it("font weights are the nine React Native knows, as strings", () => {
    for (const weight of Object.values(native.weight)) {
      expect(["100", "200", "300", "400", "500", "600", "700", "800", "900"]).toContain(weight);
    }
  });

  it("every font token has an explicit native entry (null = system font)", () => {
    expect(Object.keys(NATIVE_FONTS)).toEqual(Object.keys(scales.font));
    expect(native.font).toEqual(NATIVE_FONTS);
  });
});

/** Parses one `@keyframes prism-<name>` block of tokens.css into frames. */
function cssFrames(css: string, name: string) {
  const body = new RegExp(`@keyframes prism-${name} \\{([\\s\\S]*?)\\n\\}`).exec(css)?.[1];
  if (body === undefined) throw new Error(`no @keyframes prism-${name}`);
  const offset = (at: string) => (at === "from" ? 0 : at === "to" ? 1 : Number.parseFloat(at) / 100);
  // "0%, 100% { … }" is one block for two frames
  return [...body.matchAll(/([a-z0-9%,\s]+?)\s*\{([^}]*)\}/g)]
    .flatMap(([, selectors, decls]) => {
      const props = Object.fromEntries(
        [...decls!.matchAll(/([a-z-]+)\s*:\s*([^;]+);/g)].map(([, p, v]) => [p!, v!.trim()]),
      );
      return selectors!.split(",").map((at) => ({ offset: offset(at.trim()), ...props }));
    })
    .sort((a, b) => a.offset - b.offset);
}

describe("native keyframes", () => {
  it.each(Object.keys(NATIVE_KEYFRAMES))("%s matches its tokens.css definition", (name) => {
    const frames = NATIVE_KEYFRAMES[name as keyof typeof NATIVE_KEYFRAMES].map((frame) => ({
      offset: frame.offset,
      ...("opacity" in frame ? { opacity: String(frame.opacity) } : {}),
      ...("transform" in frame
        ? {
            transform: frame.transform
              .map((op) => Object.entries(op).map(([fn, arg]) => `${fn}(${arg})`)[0])
              .join(" "),
          }
        : {}),
    }));
    expect(frames).toEqual(cssFrames(buildTokensCss(), name));
  });

  it("frames are in order and offsets lie in [0, 1]", () => {
    for (const frames of Object.values(NATIVE_KEYFRAMES)) {
      const offsets = frames.map((f) => f.offset);
      expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
      expect(offsets.every((o) => o >= 0 && o <= 1)).toBe(true);
    }
  });
});
