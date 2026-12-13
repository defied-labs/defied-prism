/**
 * Text transitions run into PrismText with CSS inheritance: the label of a
 * slot whose color transitions animates with it, a child that sets its own
 * color doesn't, and line height follows an animated font size.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";
import type { NativeRecipe } from "@defied/prism-core/styles";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismProvider, RecipeScope, Slot } from "../src";

const recipe = (base: Record<string, unknown>, slots: Record<string, unknown> = {}): NativeRecipe =>
  lowerRecipeNative({ name: "probe", format: 2, base: { display: "flex", ...base }, slots } as unknown as Recipe);

// Linear, 1 s: half-way is half-way
const linear = (property: string) => ({ property, duration: "1000ms", easing: "linear" });

interface ProbeProps {
  recipe: NativeRecipe;
  root?: Set<string>;
  animate?: boolean;
  report?: () => void;
  capabilities?: Record<string, string>;
  children?: React.ReactNode;
}

function Probe(props: ProbeProps) {
  return (
    <PrismProvider theme="light" reducedMotion={false} animate={props.animate} onReducedEffect={props.report} capabilities={props.capabilities as never}>
      <RecipeScope recipe={props.recipe} variants={{}} root={props.root ?? new Set()}>
        <Slot name="root">{props.children ?? "Label"}</Slot>
      </RecipeScope>
    </PrismProvider>
  );
}

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const red = (text: string) => Number(/rgba?\((\d+)/.exec(screen.getByText(text).style.color)?.[1]);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("text transitions (text-motion.ts)", () => {
  // Black to red on hover: the red channel runs 0 -> 255
  const fading = recipe({ color: "#000000", transition: [linear("color")], _hover: { color: "#ff0000" } }, { own: { color: "#0000ff" } });

  it("animates the slot's label color, as CSS animates the inherited color", () => {
    const view = render(<Probe recipe={fading} />);
    expect(red("Label")).toBe(0);
    view.rerender(<Probe recipe={fading} root={new Set(["hover"])} />);
    advance(500);
    expect(red("Label")).toBeGreaterThan(100);
    expect(red("Label")).toBeLessThan(160);
    advance(600);
    expect(red("Label")).toBe(255);
  });

  it("passes the animated color through a child slot that doesn't set it, not one that does", () => {
    const nested = (
      <>
        <Slot name="inherit">Inherits</Slot>
        <Slot name="own">Own</Slot>
      </>
    );
    const view = render(<Probe recipe={fading}>{nested}</Probe>);
    view.rerender(
      <Probe recipe={fading} root={new Set(["hover"])}>
        {nested}
      </Probe>,
    );
    advance(500);
    expect(red("Inherits")).toBeGreaterThan(100);
    expect(red("Inherits")).toBeLessThan(160);
    // Sets its own blue: the parent's transition isn't its value
    expect(screen.getByText("Own").style.color).toBe("rgb(0, 0, 255)");
  });

  it("keeps line height a ratio of an animated font size", () => {
    const growing = recipe({ fontSize: "10px", lineHeight: "2", transition: [linear("fontSize")], _hover: { fontSize: "30px" } });
    const view = render(<Probe recipe={growing} />);
    view.rerender(<Probe recipe={growing} root={new Set(["hover"])} />);
    advance(500);
    const label = screen.getByText("Label").style;
    const size = Number.parseFloat(label.fontSize);
    expect(size).toBeGreaterThan(17);
    expect(size).toBeLessThan(23);
    expect(Number.parseFloat(label.lineHeight)).toBeCloseTo(size * 2, 0);
  });

  it("snaps with the driver off", () => {
    const view = render(<Probe recipe={fading} animate={false} />);
    view.rerender(<Probe recipe={fading} root={new Set(["hover"])} animate={false} />);
    expect(red("Label")).toBe(255);
  });

  it("reports a weight transition, which can't animate here, and runs the rest", () => {
    const report = vi.fn();
    // Lowering refuses it; a hand-built NativeRecipe (registry JSON) can still carry one
    const lowered = recipe({ color: "#000000", transition: [linear("color")], _hover: { color: "#ff0000", fontWeight: "700" } });
    const bolding: NativeRecipe = {
      ...lowered,
      rules: lowered.rules.map((rule) =>
        Array.isArray(rule.style.transition) ? { ...rule, style: { ...rule.style, transition: [...rule.style.transition, linear("fontWeight")] } } : rule,
      ) as NativeRecipe["rules"],
    };
    const view = render(<Probe recipe={bolding} report={report} />);
    expect(report.mock.calls.map((c) => [c[0].property, c[0].detail])).toEqual([["textTransition", "fontWeight can't animate on React Native"]]);
    view.rerender(<Probe recipe={bolding} root={new Set(["hover"])} report={report} />);
    advance(500);
    expect(red("Label")).toBeGreaterThan(100);
    expect(screen.getByText("Label").style.fontWeight).toBe("700");
  });

  it("gives a child with its own font size its own line height, during and after a parent's size transition", () => {
    const growing = recipe({ fontSize: "10px", lineHeight: "2", transition: [linear("fontSize")], _hover: { fontSize: "30px" } }, { own: { fontSize: "12px" } });
    const child = <Slot name="own">Own</Slot>;
    const view = render(<Probe recipe={growing}>{child}</Probe>);
    view.rerender(
      <Probe recipe={growing} root={new Set(["hover"])}>
        {child}
      </Probe>,
    );
    // CSS inherits the ratio, not the parent's pixels: 12px x 2
    for (const ms of [500, 1500]) {
      advance(ms);
      expect([screen.getByText("Own").style.fontSize, Number.parseFloat(screen.getByText("Own").style.lineHeight)]).toEqual(["12px", 24]);
    }
  });

  it("animates letter spacing", () => {
    const spacing = recipe({ letterSpacing: "0px", transition: [linear("letterSpacing")], _hover: { letterSpacing: "4px" } });
    const view = render(<Probe recipe={spacing} />);
    view.rerender(<Probe recipe={spacing} root={new Set(["hover"])} />);
    advance(500);
    expect(Number.parseFloat(screen.getByText("Label").style.letterSpacing)).toBeCloseTo(2, 0);
  });

  it("stops at a nested provider: its own theme, and its own animate setting", () => {
    const inner = (animate?: boolean) => (
      <PrismProvider theme="dark" reducedMotion={false} animate={animate}>
        <RecipeScope recipe={recipe({})} variants={{}} root={new Set()}>
          <Slot name="root">Inner</Slot>
        </RecipeScope>
      </PrismProvider>
    );
    const view = render(<Probe recipe={fading}>{inner()}</Probe>);
    const dark = screen.getByText("Inner").style.color;
    view.rerender(
      <Probe recipe={fading} root={new Set(["hover"])}>
        {inner(false)}
      </Probe>,
    );
    for (const ms of [500, 1000]) {
      advance(ms);
      expect(screen.getByText("Inner").style.color).toBe(dark);
    }
  });

  it("snaps the text when a platform override drops text transitions, and still runs box transitions", () => {
    const both = recipe({
      color: "#000000",
      background: "#000000",
      transition: [linear("color"), linear("backgroundColor")],
      _hover: { color: "#ff0000", background: "#ff0000" },
    });
    const drop = { textTransition: "drop" };
    const view = render(<Probe recipe={both} capabilities={drop} report={() => {}} />);
    view.rerender(<Probe recipe={both} root={new Set(["hover"])} capabilities={drop} report={() => {}} />);
    advance(500);
    expect(red("Label")).toBe(255);
    const box = Number(/rgba?\((\d+)/.exec((screen.getByText("Label").parentElement as HTMLElement).style.backgroundColor)?.[1]);
    expect(box).toBeGreaterThan(100);
    expect(box).toBeLessThan(160);
  });

  it("reports nothing for a box-only transition when text transitions are dropped", () => {
    const report = vi.fn();
    render(<Probe recipe={recipe({ background: "#000000", transition: [linear("backgroundColor")] })} capabilities={{ textTransition: "drop" }} report={report} />);
    expect(report).not.toHaveBeenCalled();
  });
});
