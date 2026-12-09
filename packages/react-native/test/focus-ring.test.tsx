/**
 * A1 in render. react-native-web drops `enableFocusRing`, so the one mock
 * here records the props Pressable receives; everything else is real.
 */
import { cleanup, render } from "@testing-library/react";
import { forwardRef, type ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";

const received = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock("react-native", async (importOriginal) => {
  const rn = await importOriginal<typeof import("react-native")>();
  const Recording = forwardRef<unknown, ComponentProps<typeof rn.Pressable>>((props, ref) => {
    received.push(props as Record<string, unknown>);
    return <rn.Pressable {...props} ref={ref as never} />;
  });
  return { ...rn, Pressable: Recording };
});

const { PrismProvider, RecipeScope, Slot } = await import("../src");
const { probeNative, TestSwitch } = await import("./fixtures");

afterEach(() => {
  cleanup();
  received.length = 0;
});

const last = (id: string) => received.filter((p) => p.testID === id).at(-1)!;

it("turns the platform focus ring off on the Switch root, whose recipe owns focus-visible", () => {
  render(
    <PrismProvider theme="light" animate={false}>
      <TestSwitch />
    </PrismProvider>,
  );
  expect(last("root").enableFocusRing).toBe(false);
});

it("does it for a slot that styles its own focus-visible, and only there", () => {
  render(
    <PrismProvider theme="light" animate={false}>
      <RecipeScope recipe={probeNative} variants={{}} root={new Set()}>
        <Slot name="item" pressable testID="item" />
        <Slot name="plain" pressable testID="plain" />
      </RecipeScope>
    </PrismProvider>,
  );
  expect(last("item").enableFocusRing).toBe(false);
  expect("enableFocusRing" in last("plain")).toBe(false);
});
