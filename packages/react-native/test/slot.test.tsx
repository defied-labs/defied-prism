import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { createResolveCache, PrismProvider, RecipeScope, Slot, type PrismProviderProps, type ReducedEffect } from "../src";
import { ownsFocusVisible } from "../src/slot";
import { switchNative, TestSwitch, tokens } from "./fixtures";

afterEach(cleanup);

const light = tokens.themes.light;

/** "#rrggbbaa" and jsdom's "rgb(a)(…)" as comparable [r, g, b, a] */
function channels(color: string): number[] {
  if (color.startsWith("#")) {
    const [r, g, b, a] = [1, 3, 5, 7].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
    return [r!, g!, b!, Math.round((a! / 255) * 100) / 100];
  }
  const parts = /rgba?\(([^)]+)\)/.exec(color)![1]!.split(",").map((p) => Number(p.trim()));
  return [parts[0]!, parts[1]!, parts[2]!, Math.round((parts[3] ?? 1) * 100) / 100];
}

const el = (id: string) => screen.getByTestId(id);
const bg = (id: string) => channels(el(id).style.backgroundColor);

function renderIn(ui: ReactNode, props: Partial<PrismProviderProps> = {}) {
  return render(
    <PrismProvider theme="light" animate={false} {...props}>
      {ui}
    </PrismProvider>,
  );
}

describe("Slot renders the Switch recipe", () => {
  it("styles each slot from tokens, and the checked state reaches track and thumb (root -> slot)", () => {
    renderIn(<TestSwitch />);
    expect(bg("track")).toEqual(channels(light["border-strong"]));
    expect(el("thumb").style.transform).toBe("");
    fireEvent.click(el("root"));
    expect(bg("track")).toEqual(channels(light.primary));
    expect(el("thumb").style.transform).toBe("translateX(20px)");
    expect(el("track").style.width).toBe("44px");
  });

  it("applies the size variant", () => {
    renderIn(<TestSwitch size="sm" defaultChecked />);
    expect(el("track").style.width).toBe("32px");
    expect(el("thumb").style.transform).toBe("translateX(14px)");
  });

  it("follows the theme", () => {
    renderIn(<TestSwitch />, { theme: "dark" });
    expect(bg("thumb")).toEqual(channels(tokens.themes.dark.bg));
  });

  it("wraps label strings in text that inherits the root's resolved text (A6)", () => {
    renderIn(<TestSwitch label="Wi-Fi" />);
    const label = screen.getByText("Wi-Fi");
    expect(channels(label.style.color)).toEqual(channels(light.fg));
    expect(label.style.fontSize).toBe(`${tokens.text.md}px`);
    expect(label.style.lineHeight).toBe(`${tokens.text.md * tokens.leading.tight}px`);
  });

  it("shows the recipe's focus ring on keyboard focus and the disabled look when disabled", () => {
    renderIn(<TestSwitch />);
    expect(el("root").style.outlineWidth).toBe("");
    act(() => el("root").focus());
    expect(el("root").style.outlineWidth).toBe(`${tokens.focus["ring-width"]}px`);
    expect(channels(el("root").style.outlineColor)).toEqual(channels(light.ring));
    cleanup();
    renderIn(<TestSwitch disabled />);
    expect(Number(el("root").style.opacity)).toBe(tokens.opacity.disabled);
  });

  it("pins the inline-flex root to the start, but not the track under the root's centring (A5)", () => {
    renderIn(<TestSwitch />);
    expect(el("root").style.alignSelf).toBe("flex-start");
    expect(el("track").style.alignSelf).toBe("");
  });
});

describe("Slot environment", () => {
  it("drops shadows a platform can't draw and reports each one (A3)", () => {
    const effects: ReducedEffect[] = [];
    renderIn(<TestSwitch />, { capabilities: { boxShadow: "drop" }, onReducedEffect: (e) => effects.push(e) });
    expect(el("thumb").style.boxShadow).toBe("");
    expect(effects).toEqual([{ recipe: "switch", slot: "thumb", property: "boxShadow", platform: "web" }]);
    cleanup();
    renderIn(<TestSwitch />);
    expect(el("thumb").style.boxShadow).not.toBe("");
  });

  it("shares resolved styles across instances in the same state (V8)", () => {
    const cache = createResolveCache();
    renderIn(
      <>
        <TestSwitch />
        <TestSwitch />
      </>,
      { cache },
    );
    expect(cache.stats).toMatchObject({ misses: 3, hits: 3 });
  });

  it("suppresses the platform focus ring only where the recipe owns focus-visible (A1)", () => {
    expect(ownsFocusVisible(switchNative, "root")).toBe(true);
    expect(ownsFocusVisible(switchNative, "thumb")).toBe(false);
  });

  it("fails loudly without a provider, a scope, or a known theme", () => {
    const quiet = console.error;
    console.error = () => undefined;
    try {
      expect(() => render(<TestSwitch />)).toThrow(/PrismProvider/);
      expect(() => renderIn(<Slot name="root" />)).toThrow(/RecipeScope/);
      expect(() => renderIn(<TestSwitch />, { theme: "sepia" })).toThrow(/Unknown theme "sepia"/);
      expect(() =>
        renderIn(
          <RecipeScope recipe={switchNative} variants={{ size: "xl" }} root={new Set()}>
            <Slot name="root" />
          </RecipeScope>,
        ),
      ).toThrow(/switch size/);
    } finally {
      console.error = quiet;
    }
  });
});
