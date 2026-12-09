import { forwardRef, useMemo, type ReactNode } from "react";
import type { GestureResponderEvent, View } from "react-native";
import { useControllableState } from "@defied/prism-react/native";
import {
  composeHandlers,
  defaultPrevented,
  RecipeScope,
  Slot,
  useInteraction,
  type NativeRecipe,
  type SlotProps,
} from "@defied/prism-react-native";

export interface SwitchProps
  extends Omit<SlotProps, "name" | "part" | "self" | "pressable" | "role" | "children"> {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  size?: "sm" | "md";
  disabled?: boolean;
  /** The label: strings inherit the switch's text style. */
  children?: ReactNode;
}

// Filled in by `prism add` from the component's recipe.
const recipe: NativeRecipe = {{STYLE_SLOTS}};

export const Switch = forwardRef<View, SwitchProps>(
  (
    {
      checked: checkedProp,
      defaultChecked = false,
      onCheckedChange,
      size = "md",
      disabled = false,
      children,
      onPress,
      ...props
    },
    ref,
  ) => {
    const [checked, setChecked] = useControllableState({
      value: checkedProp,
      defaultValue: defaultChecked,
      onChange: onCheckedChange,
    });
    const { states, handlers } = useInteraction({ disabled });
    // One state set feeds the styles and the accessibility props (§9.2)
    const root = useMemo(
      () => (checked ? new Set([...states, "checked"]) : states),
      [states, checked],
    );
    const on = root.has("checked");
    const variants = useMemo(() => ({ size }), [size]);

    return (
      <RecipeScope recipe={recipe} variants={variants} root={root}>
        <Slot
          {...props}
          {...composeHandlers(handlers, props)}
          ref={ref}
          name="root"
          pressable
          role="switch"
          aria-checked={on}
          aria-disabled={root.has("disabled")}
          disabled={root.has("disabled")}
          onPress={(event: GestureResponderEvent) => {
            onPress?.(event);
            if (!defaultPrevented(event)) setChecked(!on);
          }}
        >
          <Slot name="track">
            <Slot name="thumb" />
          </Slot>
          {children}
        </Slot>
      </RecipeScope>
    );
  },
);

Switch.displayName = "Switch";
