import { forwardRef, useEffect, useMemo, type ReactNode } from "react";
import type { GestureResponderEvent, View } from "react-native";
import { useMachine } from "@defied/prism-react/native";
import { buttonMachineDefinition, ButtonEvents } from "@defied/prism-core/components/button";
import {
  composeHandlers,
  RecipeScope,
  Slot,
  useInteraction,
  type NativeRecipe,
  type SlotProps,
} from "@defied/prism-react-native";

export interface ButtonProps
  extends Omit<SlotProps, "name" | "part" | "self" | "pressable" | "role" | "children"> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive" | "link";
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  fullWidth?: boolean;
  /** Shows a spinner and ignores presses while staying focusable. */
  loading?: boolean;
  disabled?: boolean;
  /** The label: strings inherit the button's text style (tone, size, underline). */
  children?: ReactNode;
}

// Filled in by `prism add` from the component's recipe.
const recipe: NativeRecipe = {{STYLE_SLOTS}};

/**
 * The web Button's behavior on React Native: the same machine, fed by
 * Pressable's events. There is no `asChild`: React Native has no element to
 * merge props onto; wrap the Button in the element instead.
 */
export const Button = forwardRef<View, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      fullWidth = false,
      loading = false,
      disabled = false,
      children,
      onPress,
      onLongPress,
      onPressIn,
      onPressOut,
      onFocus,
      onBlur,
      dataSet,
      ...props
    },
    ref,
  ) => {
    const { status, send } = useMachine(buttonMachineDefinition);

    // Props own disabled/loading; mirror them into the machine after render.
    // Events that don't apply to the current state are ignored.
    useEffect(() => {
      send(disabled ? ButtonEvents.disable() : ButtonEvents.enable());
      send(loading ? ButtonEvents.startLoading() : ButtonEvents.stopLoading());
    }, [disabled, loading, send]);

    const inert = disabled || loading;
    // The machine's status, as the web publishes it in data-state. Props own
    // disabled/loading both ways until the effect above catches the machine up
    const settled = status === "disabled" || status === "loading" ? "idle" : status;
    const state = disabled ? "disabled" : loading ? "loading" : settled;
    const { states, handlers } = useInteraction({ disabled });
    // One state set feeds the styles and the accessibility props (§9.2). A
    // loading button keeps focus but, like the web's
    // :enabled:not([aria-disabled="true"]), neither hovers nor presses.
    // Loading styles follow data-state="loading", which disabled overrides
    const root = useMemo(() => {
      if (!loading) return states;
      const kept = [...states].filter((s) => s !== "hover" && s !== "active");
      return new Set(disabled ? kept : [...kept, "loading"]);
    }, [states, loading, disabled]);
    const variants = useMemo(() => ({ variant, size, fullWidth }), [variant, size, fullWidth]);
    const interaction = composeHandlers(handlers, props);

    return (
      <RecipeScope recipe={recipe} variants={variants} root={root}>
        <Slot
          {...props}
          {...interaction}
          ref={ref}
          name="root"
          pressable
          role="button"
          // A composing component may own the state and slot, as on the web
          dataSet={{ ...dataSet, state: dataSet?.state ?? state, slot: dataSet?.slot ?? "button" }}
          aria-disabled={inert}
          aria-busy={loading}
          // undefined, not false: Pressable's disabled, even false, overrides
          // aria-disabled in the accessibility state screen readers announce
          disabled={root.has("disabled") || undefined}
          onPressIn={(event: GestureResponderEvent) => {
            interaction.onPressIn();
            if (!inert) send(ButtonEvents.press());
            onPressIn?.(event);
          }}
          onPressOut={(event: GestureResponderEvent) => {
            interaction.onPressOut();
            send(ButtonEvents.release());
            onPressOut?.(event);
          }}
          onFocus={(event) => {
            interaction.onFocus();
            send(ButtonEvents.focus());
            onFocus?.(event);
          }}
          onBlur={(event) => {
            interaction.onBlur();
            send(ButtonEvents.blur());
            onBlur?.(event);
          }}
          onPress={(event: GestureResponderEvent) => {
            if (!inert) onPress?.(event);
          }}
          // Only when given: a long-press handler makes Pressable skip onPress after a hold
          onLongPress={
            onLongPress &&
            ((event: GestureResponderEvent) => {
              if (!inert) onLongPress(event);
            })
          }
        >
          {loading && <Slot name="root" part="spinner" aria-hidden />}
          {children}
        </Slot>
      </RecipeScope>
    );
  },
);

Button.displayName = "Button";

export interface ButtonIconProps extends Omit<SlotProps, "name" | "part" | "self" | "pressable"> {
  children?: ReactNode;
}

/** Decorative icon slot, 1em of the button's font size: `<Button><ButtonIcon><PlusIcon /></ButtonIcon>New</Button>` */
export function ButtonIcon({ children, ...props }: ButtonIconProps) {
  return (
    <Slot {...props} name="root" part="icon" aria-hidden>
      {children}
    </Slot>
  );
}
