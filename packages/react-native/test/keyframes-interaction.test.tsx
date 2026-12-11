/**
 * Its own file: InteractionManager is a module singleton, and a test that
 * unmounts mid-transition leaves its clean-up tick to the fake timers.
 */
import { act, cleanup, render } from "@testing-library/react";
import { lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";
import { InteractionManager } from "react-native";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PrismProvider, RecipeScope, Slot } from "../src";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("an endless keyframe run doesn't hold InteractionManager (react-native-web's lists wait on it)", () => {
  InteractionManager.setDeadline(1000);
  const spinner = lowerRecipeNative({
    name: "probe",
    format: 2,
    base: { display: "flex", width: "10px", height: "10px", animation: [{ keyframes: "spin", duration: "700ms", easing: "linear", iterations: "infinite" }] },
  } as unknown as Recipe);
  render(
    <PrismProvider theme="light" reducedMotion={false}>
      <RecipeScope recipe={spinner} variants={{}} root={new Set()}>
        <Slot name="root" />
      </RecipeScope>
    </PrismProvider>,
  );
  act(() => void vi.advanceTimersByTime(100));
  const task = vi.fn();
  InteractionManager.runAfterInteractions(task);
  act(() => void vi.advanceTimersByTime(1000));
  expect(task).toHaveBeenCalled();
});
