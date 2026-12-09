/**
 * The Switch RN template as `prism add` will ship it: the real template file
 * with the compiled native recipe injected at {{STYLE_SLOTS}}. Covers gate 1
 * V3 (dp geometry), V5 (states, keyboard on web), V6 (text) and V7 (motion)
 * on react-native-web. Devices cover platform visuals and native keyboard
 * activation (RN Windows/macOS).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef, type ComponentType, type Ref } from "react";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PrismProvider } from "../src";
import { switchNative, tokens } from "./fixtures";

const TEMPLATE = resolve(__dirname, "../../core/components/switch/templates/react-native/Switch.tsx");
const GENERATED = resolve(__dirname, ".generated/Switch.tsx");

const source = readFileSync(TEMPLATE, "utf8");
mkdirSync(resolve(GENERATED, ".."), { recursive: true });
writeFileSync(GENERATED, source.split("{{STYLE_SLOTS}}").join(JSON.stringify(switchNative, null, 2)));

type SwitchType = ComponentType<Record<string, unknown> & { ref?: Ref<unknown> }>;
// A computed path: Vite would resolve a literal one before the file exists
const { Switch } = (await import(/* @vite-ignore */ GENERATED)) as { Switch: SwitchType };

afterEach(cleanup);

const light = tokens.themes.light;
const el = (id: string) => screen.getByTestId(id);
const px = (n: number) => `${n}px`;

/** The template has no testIDs (they'd ship to users); find slots by structure */
function slots() {
  const root = screen.getByRole("switch");
  const track = root.firstElementChild as HTMLElement;
  return { root, track, thumb: track.firstElementChild as HTMLElement };
}

function show(props: Record<string, unknown> = {}, theme = "light", motion = false) {
  return render(
    <PrismProvider theme={theme} animate={motion} reducedMotion={motion ? false : undefined}>
      <Switch {...props} />
    </PrismProvider>,
  );
}

const press = (key: string) => {
  const { root } = slots();
  act(() => {
    fireEvent.keyDown(root, { key });
    fireEvent.keyUp(root, { key });
  });
};

describe("Switch template", () => {
  it("has exactly one {{STYLE_SLOTS}} and type-checks once the recipe is injected", () => {
    expect(source.split("{{STYLE_SLOTS}}")).toHaveLength(2);
    const config = ts.getParsedCommandLineOfConfigFile(resolve(__dirname, "../tsconfig.json"), {}, {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n"));
      },
    })!;
    const program = ts.createProgram([GENERATED], { ...config.options, noEmit: true });
    const errors = ts
      .getPreEmitDiagnostics(program, program.getSourceFile(GENERATED))
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
    expect(errors).toEqual([]);
  }, 60_000);

  it.each([
    ["sm", 32, 18, 14],
    ["md", 44, 24, 20],
  ] as const)("has the web's geometry in dp at size %s (V3)", (size, trackWidth, trackHeight, thumb) => {
    show({ size, defaultChecked: true });
    const { root, track, thumb: knob } = slots();
    expect([track.style.width, track.style.height]).toEqual([px(trackWidth), px(trackHeight)]);
    expect([knob.style.width, knob.style.height]).toEqual([px(thumb), px(thumb)]);
    expect(knob.style.transform).toBe(`translateX(${px(thumb)})`);
    expect(track.style.padding).toBe("2px");
    expect(root.style.gap).toBe("8px");
  });

  it("toggles on press and drives the track and thumb from checked (V5)", () => {
    const onCheckedChange = vi.fn();
    show({ onCheckedChange });
    const { root, track } = slots();
    expect(root.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(root);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(root.getAttribute("aria-checked")).toBe("true");
    expect(track.style.backgroundColor).toBe(rgb(light.primary));
  });

  it("follows a controlled checked prop and leaves it to the owner", () => {
    const onCheckedChange = vi.fn();
    show({ checked: false, onCheckedChange });
    fireEvent.click(slots().root);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(slots().root.getAttribute("aria-checked")).toBe("false");
  });

  it("applies the disabled opacity and blocks toggling (V5)", () => {
    const onCheckedChange = vi.fn();
    show({ disabled: true, onCheckedChange });
    const { root } = slots();
    expect(Number(root.style.opacity)).toBe(tokens.opacity.disabled);
    expect(root.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(root);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("calls the consumer's onPress first and lets it cancel the toggle", () => {
    const onPress = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    show({ onPress });
    fireEvent.click(slots().root);
    expect(onPress).toHaveBeenCalledOnce();
    expect(slots().root.getAttribute("aria-checked")).toBe("false");
  });

  it("keeps the consumer's focus handlers and still shows the recipe's ring", () => {
    const onFocus = vi.fn();
    show({ onFocus });
    act(() => slots().root.focus());
    expect(onFocus).toHaveBeenCalledOnce();
    expect(slots().root.style.outlineWidth).toBe(px(tokens.focus["ring-width"]));
  });

  it("gives label strings the inherited text of its size (V6)", () => {
    show({ size: "sm", children: "Wi-Fi" });
    const label = screen.getByText("Wi-Fi");
    expect(label.style.color).toBe(rgb(light.fg));
    expect(label.style.fontSize).toBe(px(tokens.text.sm));
    expect(label.style.lineHeight).toBe(px(tokens.text.sm * tokens.leading.tight));
  });

  it("follows the theme without recompiling (V3)", () => {
    show({}, "dark");
    expect(slots().thumb.style.backgroundColor).toBe(rgb(tokens.themes.dark.bg));
  });

  it("defaults to the md size", () => {
    show({ defaultChecked: true });
    const { track, thumb } = slots();
    expect([track.style.width, track.style.height, thumb.style.width]).toEqual(["44px", "24px", "20px"]);
  });

  it.each(["Enter", " "])("toggles once on %j, as contract.keyboard declares (V5)", (key) => {
    const onCheckedChange = vi.fn();
    show({ onCheckedChange });
    press(key);
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
    expect(slots().root.getAttribute("aria-checked")).toBe("true");
  });

  it.each(["Enter", " "])("ignores %j while disabled", (key) => {
    const onCheckedChange = vi.fn();
    show({ disabled: true, onCheckedChange });
    press(key);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("stops Space from scrolling the page", () => {
    show();
    const event = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    act(() => void slots().root.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
  });

  it("leaves the tab order and drops its ring when disabled, like a disabled button", () => {
    const { rerender } = show();
    act(() => slots().root.focus());
    expect(slots().root.style.outlineWidth).toBe(px(tokens.focus["ring-width"]));
    rerender(
      <PrismProvider theme="light" animate={false}>
        <Switch disabled />
      </PrismProvider>,
    );
    expect(slots().root.style.outlineWidth).toBe("");
    expect(slots().root.getAttribute("tabindex")).not.toBe("0");
  });

  it("keeps the consumer's blur handler alongside the runtime's", () => {
    const onBlur = vi.fn();
    show({ onBlur });
    act(() => slots().root.focus());
    act(() => slots().root.blur());
    expect(onBlur).toHaveBeenCalledOnce();
    expect(slots().root.style.outlineWidth).toBe("");
  });

  it("doesn't let a consumer contradict its state with aria props", () => {
    show({ "aria-checked": true, role: "button" });
    expect(slots().root.getAttribute("aria-checked")).toBe("false");
  });

  it("animates the track and thumb at duration.fast, and snaps under reduced motion (V7)", () => {
    vi.useFakeTimers();
    try {
      show({}, "light", true);
      fireEvent.click(slots().root);
      expect(slots().thumb.style.transform).toBe("translateX(0px)");
      act(() => void vi.advanceTimersByTime(tokens.duration.fast / 2));
      expect(slots().thumb.style.transform).not.toMatch(/translateX\((0|20)px\)/);
      act(() => void vi.advanceTimersByTime(tokens.duration.fast));
      expect(slots().thumb.style.transform).toBe("translateX(20px)");
      expect(slots().track.style.backgroundColor).toBe(rgb(light.primary));
      cleanup();
      render(
        <PrismProvider theme="light" reducedMotion>
          <Switch />
        </PrismProvider>,
      );
      fireEvent.click(slots().root);
      expect(slots().thumb.style.transform).toBe("translateX(20px)");
    } finally {
      vi.useRealTimers();
    }
  });

  it("forwards its ref to the pressable root and passes other props through", () => {
    const ref = createRef<HTMLElement>();
    show({ ref, testID: "wifi" });
    expect(ref.current).toBe(el("wifi"));
    expect(ref.current).toBe(slots().root);
  });
});

/** "#rrggbbaa" as jsdom serializes an opaque color */
function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
