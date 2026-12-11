import { describe, expect, it } from "vitest";

import { capabilitiesFor, reportOnce, warnReducedEffect, type ReducedEffect } from "../src/capabilities";
import { flowOf, toNativeStyle, type StyleContext } from "../src/style";

const ctx = (over: Partial<StyleContext> = {}): StyleContext => ({
  parentFlow: "block",
  capabilities: { boxShadow: "supported" },
  ...over,
});

describe("toNativeStyle display (A5)", () => {
  it("shrinks inline boxes in block flow, where RN would stretch them", () => {
    expect(toNativeStyle({ display: "inline-flex" }, ctx()).style).toEqual({ display: "flex", alignSelf: "flex-start" });
    expect(toNativeStyle({ display: "inline-block" }, ctx()).style).toEqual({ display: "flex", alignSelf: "flex-start" });
  });

  it("places them where the inherited text-align would on the web", () => {
    expect(toNativeStyle({ display: "inline-flex" }, ctx({ textAlign: "center" })).style.alignSelf).toBe("center");
    expect(toNativeStyle({ display: "inline-flex" }, ctx({ textAlign: "right" })).style.alignSelf).toBe("flex-end");
    expect(toNativeStyle({ display: "inline-flex" }, ctx({ textAlign: "justify" })).style.alignSelf).toBe("flex-start");
  });

  it("leaves them to the parent inside a flex container, which makes them plain flex items on the web", () => {
    expect(toNativeStyle({ display: "inline-flex" }, ctx({ parentFlow: "flex" })).style).toEqual({ display: "flex" });
  });

  it("lets the recipe's own alignSelf win over the inline-box placement", () => {
    expect(toNativeStyle({ alignSelf: "center", display: "inline-flex" }, ctx()).style).toEqual({
      display: "flex",
      alignSelf: "center",
    });
  });

  it("maps block to flex and keeps none", () => {
    expect(toNativeStyle({ display: "block" }, ctx()).style).toEqual({ display: "flex" });
    expect(toNativeStyle({ display: "none" }, ctx()).style).toEqual({ display: "none" });
  });

  it("throws on a display with no native lowering instead of guessing", () => {
    expect(() => toNativeStyle({ display: "grid" }, ctx())).toThrow(/display "grid"/);
  });

  it("knows which boxes lay out children as flex items", () => {
    expect([flowOf("flex"), flowOf("inline-flex"), flowOf("block"), flowOf("inline-block"), flowOf(undefined)]).toEqual([
      "flex",
      "flex",
      "block",
      "block",
      "block",
    ]);
  });
});

describe("toNativeStyle decorations", () => {
  it("splits outline into RN's three properties and turns none into width 0", () => {
    expect(toNativeStyle({ outline: { width: 2, style: "solid", color: "#000000ff" } }, ctx()).style).toEqual({
      outlineWidth: 2,
      outlineStyle: "solid",
      outlineColor: "#000000ff",
    });
    expect(toNativeStyle({ outline: null }, ctx()).style).toEqual({ outlineWidth: 0 });
  });

  const layer = { x: 0, y: 1, blur: 2, spread: 0, color: "#0000000d" };

  it("renames shadow layer fields to RN's boxShadow objects", () => {
    expect(toNativeStyle({ boxShadow: [layer] }, ctx()).style).toEqual({
      boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 2, spreadDistance: 0, color: "#0000000d" }],
    });
  });

  it("drops shadows where the platform can't draw them, and says so (A3)", () => {
    const result = toNativeStyle({ boxShadow: [layer], opacity: 1 }, ctx({ capabilities: { boxShadow: "drop" } }));
    expect(result.style).toEqual({ opacity: 1 });
    expect(result.dropped).toEqual(["boxShadow"]);
  });

  it("doesn't report an empty shadow as a drop", () => {
    expect(toNativeStyle({ boxShadow: [] }, ctx({ capabilities: { boxShadow: "drop" } })).dropped).toEqual([]);
  });

  it("passes everything else through untouched", () => {
    const box = { width: 44, backgroundColor: "#ffffffff", transform: [{ translateX: 20 }] };
    expect(toNativeStyle(box, ctx()).style).toEqual(box);
  });
});

describe("capabilities", () => {
  it("drops box shadows on Windows only, where they were measured square", () => {
    expect(capabilitiesFor("windows").boxShadow).toBe("drop");
    expect(capabilitiesFor("android").boxShadow).toBe("supported");
    expect(capabilitiesFor("ios").boxShadow).toBe("supported");
  });

  it("runs keyframe animations everywhere (keyframes.ts); drops text transitions until PrismText animates", () => {
    for (const platform of ["android", "ios", "windows", "macos"]) {
      expect(capabilitiesFor(platform)).toMatchObject({ animation: "supported", textTransition: "drop" });
    }
  });

  it("takes overrides, and rejects unknown capabilities or values instead of ignoring them", () => {
    expect(capabilitiesFor("windows", { boxShadow: "supported" }).boxShadow).toBe("supported");
    expect(() => capabilitiesFor("ios", { boxShadow: "dropp" as never })).toThrow(/must be "supported" or "drop"/);
    expect(() => capabilitiesFor("ios", { shadows: "drop" } as never)).toThrow(/Unknown capability "shadows"/);
  });

  it("reports once per recipe, slot and property", () => {
    const seen: ReducedEffect[] = [];
    const report = reportOnce((e) => seen.push(e));
    const effect = { recipe: "switch", slot: "thumb", property: "boxShadow", platform: "windows" } as const;
    report(effect);
    report(effect);
    report({ ...effect, slot: "track" });
    expect(seen.map((e) => e.slot)).toEqual(["thumb", "track"]);
  });

  it("words the default warning with platform, property, recipe and slot", () => {
    const messages: string[] = [];
    warnReducedEffect((m) => messages.push(m))({ recipe: "switch", slot: "thumb", property: "boxShadow", platform: "windows" });
    expect(messages).toEqual([
      "[prism] windows: dropped boxShadow on switch thumb (not rendered faithfully on this platform).",
    ]);
  });
});
