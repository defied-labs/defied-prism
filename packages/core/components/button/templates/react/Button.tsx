"use client";

import {
  Children,
  cloneElement,
  forwardRef,
  isValidElement,
  useEffect,
  type ButtonHTMLAttributes,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { resolveSlotChild, Slot, useMachine } from "@defied/prism-react";
import {
  buttonMachineDefinition,
  ButtonEvents,
} from "@defied/prism-core/components/button";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive" | "link";
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  fullWidth?: boolean;
  /** Shows a spinner and ignores activation while staying focusable. */
  loading?: boolean;
  /**
   * Merge onto the single child instead of rendering a `<button>`, e.g. a
   * link that looks like a button: `<Button asChild><a href="/docs">Docs</a></Button>`.
   * `disabled` and `loading` become `aria-disabled` and block activation.
   */
  asChild?: boolean;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = {{STYLE_SLOTS}};

const isPressKey = (key: string) => key === " " || key === "Enter";
// Space doesn't activate links: only Enter shows the pressed state
const isLinkPressKey = (key: string) => key === "Enter";

/** The single child with `before` prepended to its own children. */
function withLeading(child: ReactNode, before: ReactNode): ReactElement | null {
  const only = Children.only(resolveSlotChild(child));
  if (!isValidElement<{ children?: ReactNode }>(only)) return null;
  return before ? cloneElement(only, undefined, before, only.props.children) : only;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      fullWidth = false,
      loading = false,
      disabled = false,
      asChild = false,
      type = "button",
      className,
      children,
      onClick,
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
      onKeyDown,
      onKeyUp,
      onFocus,
      onBlur,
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

    const variants = { variant, size, fullWidth };
    const inert = disabled || loading;
    // Props own disabled/loading both ways until the effect above catches the machine up
    const settled = status === "disabled" || status === "loading" ? "idle" : status;
    const state = disabled ? "disabled" : loading ? "loading" : settled;

    const pressKey = asChild ? isLinkPressKey : isPressKey;
    const spinner = loading && <span data-part="spinner" aria-hidden="true" />;
    const shared = {
      ...props,
      // Loading stays focusable (aria-disabled) so focus isn't lost mid-action
      "aria-disabled": (asChild ? inert : loading) || undefined,
      "aria-busy": loading || undefined,
      // A component composing this one (e.g. a dialog trigger) may name the
      // slot and own the state attribute
      "data-state": (props as { "data-state"?: string })["data-state"] ?? state,
      "data-slot": (props as { "data-slot"?: string })["data-slot"] ?? "button",
      ...variantData(variants),
      className: slotClass(slots, "root", variants, className),
      onClick: (event: MouseEvent<HTMLButtonElement>) => {
        if (inert) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      },
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        if (!inert && event.button === 0) send(ButtonEvents.press());
        onPointerDown?.(event);
      },
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
        send(ButtonEvents.release());
        onPointerUp?.(event);
      },
      // Leaving cancels the press. The pointer isn't captured: a captured one
      // clicks the button even when released somewhere else
      onPointerLeave: (event: PointerEvent<HTMLButtonElement>) => {
        send(ButtonEvents.release());
        onPointerLeave?.(event);
      },
      onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => {
        send(ButtonEvents.release());
        onPointerCancel?.(event);
      },
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (!inert && !event.repeat && pressKey(event.key)) send(ButtonEvents.press());
        onKeyDown?.(event);
      },
      onKeyUp: (event: KeyboardEvent<HTMLButtonElement>) => {
        if (pressKey(event.key)) send(ButtonEvents.release());
        onKeyUp?.(event);
      },
      onFocus: (event: FocusEvent<HTMLButtonElement>) => {
        send(ButtonEvents.focus());
        onFocus?.(event);
      },
      onBlur: (event: FocusEvent<HTMLButtonElement>) => {
        send(ButtonEvents.blur());
        onBlur?.(event);
      },
    };

    if (asChild) {
      const child = withLeading(children, spinner);
      if (!child) return null;
      // No `type`/`disabled`: links don't support them; aria-disabled does the job
      return (
        <Slot {...(shared as HTMLAttributes<HTMLElement>)} ref={ref as Ref<HTMLElement>}>
          {child}
        </Slot>
      );
    }
    return (
      <button {...shared} ref={ref} type={type} disabled={disabled}>
        {spinner}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";

/** Decorative icon slot: `<Button><ButtonIcon><PlusIcon /></ButtonIcon>New</Button>` */
export function ButtonIcon({ children, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span {...props} data-part="icon" aria-hidden="true">
      {children}
    </span>
  );
}
