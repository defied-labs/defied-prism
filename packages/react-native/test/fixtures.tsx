import { useMemo, useState, type ReactNode } from "react";
import { lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";
import { buildTokensNative } from "@defied/prism-tokens";

import switchRecipe from "../../core/components/switch/recipe.json";
import { RecipeScope, Slot, useInteraction, type NativeRecipe } from "../src";

/** The real Switch recipe through the real compiler, not a hand-written fixture. */
export const switchNative: NativeRecipe = lowerRecipeNative(switchRecipe as unknown as Recipe);
export const tokens = buildTokensNative();

/** A minimal switch over the runtime: what a template is allowed to do. */
export function TestSwitch(props: { size?: "sm" | "md"; disabled?: boolean; label?: ReactNode; defaultChecked?: boolean }) {
  const [checked, setChecked] = useState(props.defaultChecked ?? false);
  const { states, handlers } = useInteraction({ disabled: props.disabled });
  const root = useMemo(() => (checked ? new Set([...states, "checked"]) : states), [states, checked]);
  return (
    <RecipeScope recipe={switchNative} variants={{ size: props.size }} root={root}>
      <Slot
        name="root"
        pressable
        testID="root"
        role="switch"
        aria-checked={checked}
        disabled={props.disabled}
        onPress={() => setChecked((c) => !c)}
        {...handlers}
      >
        <Slot name="track" testID="track">
          <Slot name="thumb" testID="thumb" />
        </Slot>
        {props.label}
      </Slot>
    </RecipeScope>
  );
}

/**
 * A second real recipe for what Switch doesn't exercise: a slot's own
 * focus-visible, a text transition and a keyframe animation.
 */
export const probeNative: NativeRecipe = lowerRecipeNative({
  name: "probe",
  format: 2,
  base: { display: "flex", _focusVisible: { opacity: "0.5" } },
  slots: {
    item: {
      display: "flex",
      color: "{color.fg}",
      transition: [{ property: "color", duration: "{duration.fast}" }],
      _focusVisible: { opacity: "0.5" },
    },
    plain: { display: "flex" },
    spinner: { display: "block", animation: [{ keyframes: "spin", duration: "{duration.slow}", iterations: "infinite" }] },
  },
  variants: {},
  defaultVariants: {},
} as unknown as Recipe);
