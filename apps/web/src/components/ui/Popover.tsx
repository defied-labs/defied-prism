"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type HTMLAttributes,
  type MutableRefObject,
  type ReactElement,
  type Ref,
} from "react";
import { useAnchor, Slot, useComposedRefs, useControllableState, usePresence } from "@defied/prism-react";
import { getFocusable, onDismiss, slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { Button, type ButtonProps } from "./Button";
import { tailwindSlots } from "@defied/prism-core/tailwind";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "relative inline-flex",
    "variants": {}
  },
  "content": {
    "base": "absolute z-(--prism-z-dropdown) box-border [width:max-content] max-w-[20rem] [max-height:var(--prism-available-height,_none)] [overflow:var(--prism-overflow,_visible)] p-prism-4 rounded-prism-md border border-solid border-prism-border bg-prism-bg text-prism-fg shadow-prism-md font-prism-sans text-prism-sm leading-prism-normal [animation:prism-roll-in_var(--prism-duration-normal)_var(--prism-easing-emphasized)] data-[state=closed]:pointer-events-none data-[state=closed]:[animation:prism-roll-out_var(--prism-duration-fast)_var(--prism-easing-exit)_forwards] focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:var(--prism-focus-ring-offset)]",
    "variants": {
      "side": {
        "top": "data-[side=top]:bottom-[100%] data-[side=top]:left-(--prism-popover-start) data-[side=top]:right-(--prism-popover-end) data-[side=top]:[translate:var(--prism-popover-shift)_0] data-[side=top]:mb-prism-2 data-[side=top]:[transform-origin:bottom] data-[side=top]:[--prism-roll-y:1] data-[side=top]:[--prism-roll-top:100%] data-[side=top]:[--prism-roll-bottom:0]",
        "bottom": "data-[side=bottom]:top-[100%] data-[side=bottom]:left-(--prism-popover-start) data-[side=bottom]:right-(--prism-popover-end) data-[side=bottom]:[translate:var(--prism-popover-shift)_0] data-[side=bottom]:mt-prism-2 data-[side=bottom]:[transform-origin:top]",
        "left": "data-[side=left]:right-[100%] data-[side=left]:top-(--prism-popover-start) data-[side=left]:bottom-(--prism-popover-end) data-[side=left]:[translate:0_var(--prism-popover-shift)] data-[side=left]:mr-prism-2 data-[side=left]:[transform-origin:top]",
        "right": "data-[side=right]:left-[100%] data-[side=right]:top-(--prism-popover-start) data-[side=right]:bottom-(--prism-popover-end) data-[side=right]:[translate:0_var(--prism-popover-shift)] data-[side=right]:ml-prism-2 data-[side=right]:[transform-origin:top]"
      },
      "align": {
        "start": "data-[align=start]:[--prism-popover-start:0] data-[align=start]:[--prism-popover-end:auto] data-[align=start]:[--prism-popover-shift:0%]",
        "center": "data-[align=center]:[--prism-popover-start:50%] data-[align=center]:[--prism-popover-end:auto] data-[align=center]:[--prism-popover-shift:-50%]",
        "end": "data-[align=end]:[--prism-popover-start:auto] data-[align=end]:[--prism-popover-end:0] data-[align=end]:[--prism-popover-shift:0%]"
      }
    }
  }
});

const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/** A ref that always holds the latest `value`, for effects and handlers to read. */
function useLatest<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useIsomorphicLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

interface PopoverContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  contentId: string;
  triggerRef: MutableRefObject<HTMLElement | null>;
  rootRef: MutableRefObject<HTMLDivElement | null>;
}

const PopoverContext = createContext<PopoverContextValue | null>(null);

function usePopover(part: string): PopoverContextValue {
  const context = useContext(PopoverContext);
  if (!context) throw new Error(`<${part}> must be used inside <Popover>.`);
  return context;
}

export interface PopoverProps extends HTMLAttributes<HTMLDivElement> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Positioning root: the content is placed relative to it. */
export const Popover = forwardRef<HTMLDivElement, PopoverProps>(
  ({ open: openProp, defaultOpen = false, onOpenChange, className, children, ...props }, ref) => {
    const [open, setOpen] = useControllableState({
      value: openProp,
      defaultValue: defaultOpen,
      onChange: onOpenChange,
    });
    const contentId = `${useId()}-popover`;
    const triggerRef = useRef<HTMLElement | null>(null);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const composedRef = useComposedRefs(ref, rootRef);

    return (
      <PopoverContext.Provider value={{ open, setOpen, contentId, triggerRef, rootRef }}>
        <div
          {...props}
          ref={composedRef}
          data-slot="popover"
          data-state={open ? "open" : "closed"}
          className={slotClass(slots, "root", {}, className)}
        >
          {children}
        </div>
      </PopoverContext.Provider>
    );
  },
);
Popover.displayName = "Popover";

export interface PopoverTriggerProps extends ButtonProps {
  /** Render your own element (a link, an icon, a menu item) instead of a Prism Button. */
  asChild?: boolean;
}

interface PopoverButtonProps extends PopoverTriggerProps {
  fallbackVariant: ButtonProps["variant"];
  fallbackSlot: string;
}

const PopoverButton = forwardRef<HTMLButtonElement, PopoverButtonProps>(
  ({ asChild = false, fallbackVariant, fallbackSlot, children, ...props }, ref) => {
    if (asChild) {
      // Button's visual props mean nothing on the consumer's element
      const rest: Record<string, unknown> = { ...props };
      for (const key of ["variant", "size", "fullWidth", "loading"] as const) delete rest[key];
      return (
        <Slot ref={ref as Ref<HTMLElement>} {...(rest as HTMLAttributes<HTMLElement>)}>
          {children as ReactElement}
        </Slot>
      );
    }
    return (
      <Button variant={fallbackVariant} data-slot={fallbackSlot} {...props} ref={ref}>
        {children}
      </Button>
    );
  },
);
PopoverButton.displayName = "PopoverButton";

export const PopoverTrigger = forwardRef<HTMLButtonElement, PopoverTriggerProps>(
  ({ onClick, ...props }, ref) => {
    const { open, setOpen, contentId, triggerRef } = usePopover("PopoverTrigger");
    const composedRef = useComposedRefs<HTMLButtonElement>(
      ref,
      triggerRef as MutableRefObject<HTMLButtonElement | null>,
    );
    return (
      <PopoverButton
        {...props}
        ref={composedRef}
        fallbackVariant="outline"
        fallbackSlot="popover-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        data-state={open ? "open" : "closed"}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(!open);
        }}
      />
    );
  },
);
PopoverTrigger.displayName = "PopoverTrigger";

export interface PopoverContentProps extends HTMLAttributes<HTMLDivElement> {
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  /** Element to focus on open; defaults to the first focusable element, then the content. */
  initialFocus?: () => HTMLElement | null;
}

/**
 * A non-modal dialog: focus moves in on open, but is not trapped and the
 * page stays interactive. Escape (focus returns to the trigger) and outside
 * clicks close it; only the topmost layer closes, so it nests in dialogs.
 */
export const PopoverContent = forwardRef<HTMLDivElement, PopoverContentProps>(
  ({ side = "bottom", align = "center", initialFocus, className, children, ...props }, ref) => {
    const popover = usePopover("PopoverContent");
    const contentRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, contentRef);
    const variants = { side, align };
    // Lingers with data-state="closed" while the exit animation plays
    const { present, state } = usePresence(popover.open, contentRef);
    useAnchor(present, contentRef, { root: "popover", side, align });

    const setOpenRef = useLatest(popover.setOpen);
    const initialFocusRef = useLatest(initialFocus);

    useEffect(() => {
      const content = contentRef.current;
      if (!popover.open || !content) return;
      const target = initialFocusRef.current?.() ?? getFocusable(content)[0] ?? content;
      target.focus();
      return onDismiss({
        inside: () => [content, popover.triggerRef.current],
        onDismiss: (reason) => {
          setOpenRef.current(false);
          if (reason === "escape") popover.triggerRef.current?.focus();
        },
      });
    }, [popover.open, popover.triggerRef, setOpenRef, initialFocusRef]);

    if (!present) return null;

    return (
      <div
        {...props}
        ref={composedRef}
        id={popover.contentId}
        role="dialog"
        tabIndex={-1}
        data-state={state}
        data-slot="popover-content"
        {...variantData(variants)}
        className={slotClass(slots, "content", variants, className)}
      >
        {children}
      </div>
    );
  },
);
PopoverContent.displayName = "PopoverContent";

/** Closes the popover and returns focus to the trigger. */
export const PopoverClose = forwardRef<HTMLButtonElement, PopoverTriggerProps>(
  ({ onClick, ...props }, ref) => {
    const { setOpen, triggerRef } = usePopover("PopoverClose");
    return (
      <PopoverButton
        {...props}
        ref={ref}
        fallbackVariant="secondary"
        fallbackSlot="popover-close"
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          setOpen(false);
          triggerRef.current?.focus();
        }}
      />
    );
  },
);
PopoverClose.displayName = "PopoverClose";
