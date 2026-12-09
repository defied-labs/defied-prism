import { describe, expect, it } from "vitest";
import type { ResolvedTransition } from "@defied/prism-core/styles";

import { applyTracks, blend, blendable, planTracks } from "../src/motion-plan";

const t = (property: string): ResolvedTransition => ({ property, duration: 150, easing: [0.2, 0, 0, 1], delay: 0 });

describe("blend", () => {
  it("is linear in numbers and in each rgba channel, like Animated.interpolate", () => {
    expect(blend(0, 20, 0.25)).toBe(5);
    expect(blend("#000000ff", "#ff800000", 0.5)).toBe("#80400080");
    expect(blend("#000000ff", "#ff800000", 0)).toBe("#000000ff");
    expect(blend("#000000ff", "#ff800000", 1)).toBe("#ff800000");
  });

  it("blends angles in degrees", () => {
    expect(blend("0deg", "90deg", 0.5)).toBe("45deg");
  });

  it("snaps between values it can't blend", () => {
    expect(blendable("50%", "0%")).toBe(false);
    expect(blend("50%", "0%", 0.5)).toBe("50%");
    expect(blend("50%", "0%", 1)).toBe("0%");
    expect(blendable(1, "#000000ff")).toBe(false);
  });
});

describe("planTracks", () => {
  it("makes one track per transitioned property the style has", () => {
    const tracks = planTracks({ backgroundColor: "#ffffffff", opacity: 1 }, [t("backgroundColor"), t("width")]);
    expect(tracks.map((x) => [x.key, x.target])).toEqual([["backgroundColor", "#ffffffff"]]);
  });

  it("splits transform into one track per op and axis, by index", () => {
    const tracks = planTracks({ transform: [{ translateX: 20 }, { rotate: "45deg" }] }, [t("transform")]);
    expect(tracks.map((x) => [x.key, x.target])).toEqual([
      ["transform.0.translateX", 20],
      ["transform.1.rotate", "45deg"],
    ]);
  });
});

describe("applyTracks", () => {
  it("writes values back without touching the input style", () => {
    const style = { backgroundColor: "#ffffffff", transform: [{ translateX: 20 }, { scale: 1 }] };
    const out = applyTracks(style, new Map<string, unknown>([["backgroundColor", "x"], ["transform.0.translateX", "y"]]));
    expect(out).toEqual({ backgroundColor: "x", transform: [{ translateX: "y" }, { scale: 1 }] });
    expect(style.transform[0]).toEqual({ translateX: 20 });
  });
});
