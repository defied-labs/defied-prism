"use client";

import {
  createContext,
  forwardRef,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type MutableRefObject,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { Slot, useComposedRefs, useControllableState, useHydrated, usePresence } from "@defied/prism-react";
import {
  hideOthers,
  lockScroll,
  onDismiss,
  slotClass,
  trapFocus,
  variantData,
  type StyleSlots,
} from "@defied/prism-core";
import { Button, type ButtonProps } from "./Button";
import { tailwindSlots } from "@defied/prism-core/tailwind";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "",
    "variants": {}
  },
  "overlay": {
    "base": "fixed inset-0 z-(--prism-z-overlay) bg-prism-overlay [animation:prism-fade-in_var(--prism-duration-normal)_var(--prism-easing-standard)] data-[state=closed]:[animation:prism-fade-out_var(--prism-duration-fast)_var(--prism-easing-exit)_forwards]",
    "variants": {}
  },
  "content": {
    "base": "fixed z-(--prism-z-modal) box-border overflow-y-auto flex flex-col gap-prism-4 p-prism-6 border-solid border-prism-border bg-prism-bg text-prism-fg shadow-prism-lg font-prism-sans [animation:prism-slide-in_var(--prism-duration-normal)_var(--prism-easing-emphasized)] data-[state=closed]:[animation:prism-slide-out_var(--prism-duration-fast)_var(--prism-easing-exit)_forwards] data-[state=closed]:pointer-events-none focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:calc(-1_*_var(--prism-focus-ring-width))]",
    "variants": {
      "side": {
        "left": "data-[side=left]:[--prism-slide-x:-100%] data-[side=left]:[inset:0_auto_0_0] data-[side=left]:w-(--prism-drawer-size) data-[side=left]:max-w-[100vw] data-[side=left]:[border-width:0_1px_0_0]",
        "right": "data-[side=right]:[--prism-slide-x:100%] data-[side=right]:[inset:0_0_0_auto] data-[side=right]:w-(--prism-drawer-size) data-[side=right]:max-w-[100vw] data-[side=right]:[border-width:0_0_0_1px]",
        "top": "data-[side=top]:[--prism-slide-y:-100%] data-[side=top]:[inset:0_0_auto_0] data-[side=top]:h-(--prism-drawer-size) data-[side=top]:max-h-[100dvh] data-[side=top]:[border-width:0_0_1px_0]",
        "bottom": "data-[side=bottom]:[--prism-slide-y:100%] data-[side=bottom]:[inset:auto_0_0_0] data-[side=bottom]:h-(--prism-drawer-size) data-[side=bottom]:max-h-[100dvh] data-[side=bottom]:[border-width:1px_0_0_0]"
      },
      "size": {
        "sm": "data-[size=sm]:[--prism-drawer-size:20rem]",
        "md": "data-[size=md]:[--prism-drawer-size:24rem]",
        "lg": "data-[size=lg]:[--prism-drawer-size:32rem]",
        "full": "data-[size=full]:[--prism-drawer-size:100%]"
      }
    }
  },
  "title": {
    "base": "m-0 text-prism-lg font-prism-semibold leading-prism-tight",
    "variants": {}
  },
  "description": {
    "base": "m-0 text-prism-muted-fg text-prism-sm leading-prism-normal",
    "variants": {}
  },
  "footer": {
    "base": "flex flex-wrap justify-end gap-prism-2 [margin-top:auto]",
    "variants": {}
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

interface DrawerContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Remembers the DrawerTrigger that is opening the drawer. */
  setTrigger: (trigger: HTMLElement | null) => void;
  /** What opened the drawer, for focus to return to. */
  opener: HTMLElement | null;
  contentId: string;
  titleId: string;
  descriptionId: string;
  hasTitle: boolean;
  setHasTitle: (value: boolean) => void;
  hasDescription: boolean;
  setHasDescription: (value: boolean) => void;
}

const DrawerContext = createContext<DrawerContextValue | null>(null);

function useDrawer(part: string): DrawerContextValue {
  const context = useContext(DrawerContext);
  if (!context) throw new Error(`<${part}> must be used inside <Drawer>.`);
  return context;
}

export interface DrawerProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

export function Drawer({ open: openProp, defaultOpen = false, onOpenChange, children }: DrawerProps) {
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [hasTitle, setHasTitle] = useState(false);
  const [hasDescription, setHasDescription] = useState(false);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  const id = useId();

  // Focus returns to the trigger, else to what had focus (controlled opens).
  // Captured while rendering the open, before an autoFocus field inside can
  // have taken focus.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOpener(trigger ?? (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
      setTrigger(null);
    }
  }

  return (
    <DrawerContext.Provider
      value={{
        open,
        setOpen,
        setTrigger,
        opener,
        contentId: `${id}-content`,
        titleId: `${id}-title`,
        descriptionId: `${id}-description`,
        hasTitle,
        setHasTitle,
        hasDescription,
        setHasDescription,
      }}
    >
      {children}
    </DrawerContext.Provider>
  );
}

interface TriggerProps extends ButtonProps {
  /** Render your own element (a link, an icon, a menu item) instead of a Prism Button. */
  asChild?: boolean;
}

interface DrawerButtonProps extends TriggerProps {
  fallbackVariant: ButtonProps["variant"];
  fallbackSlot: string;
}

const DrawerButton = forwardRef<HTMLButtonElement, DrawerButtonProps>(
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
DrawerButton.displayName = "DrawerButton";

export const DrawerTrigger = forwardRef<HTMLButtonElement, TriggerProps>(
  ({ onClick, ...props }, ref) => {
    const { open, setOpen, setTrigger, contentId } = useDrawer("DrawerTrigger");
    return (
      <DrawerButton
        {...props}
        ref={ref}
        fallbackVariant="outline"
        fallbackSlot="drawer-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? contentId : undefined}
        data-state={open ? "open" : "closed"}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          if (!open) setTrigger(event.currentTarget);
          setOpen(!open);
        }}
      />
    );
  },
);
DrawerTrigger.displayName = "DrawerTrigger";

export interface DrawerContentProps extends Omit<HTMLAttributes<HTMLDivElement>, "role"> {
  /** Edge of the viewport the drawer slides from. */
  side?: "left" | "right" | "top" | "bottom";
  /** Width (left/right) or height (top/bottom). */
  size?: "sm" | "md" | "lg" | "full";
  /** Close when clicking outside (default true). */
  closeOnOutsideClick?: boolean;
  /** Close on Escape (default true). */
  closeOnEscape?: boolean;
  /** Element to focus on open; defaults to the first focusable element. */
  initialFocus?: () => HTMLElement | null;
}

export const DrawerContent = forwardRef<HTMLDivElement, DrawerContentProps>(
  (
    {
      side = "right",
      size = "md",
      closeOnOutsideClick = true,
      closeOnEscape = true,
      initialFocus,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const drawer = useDrawer("DrawerContent");
    const contentRef = useRef<HTMLDivElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, contentRef);
    const variants = { side, size };

    const setOpenRef = useLatest(drawer.setOpen);
    const initialFocusRef = useLatest(initialFocus);
    const openerRef = useLatest(drawer.opener);
    // Read when a dismissal happens: re-running the effect below for a changed
    // prop would move focus back to the start while the user is typing
    const closeOnEscapeRef = useLatest(closeOnEscape);
    const closeOnOutsideClickRef = useLatest(closeOnOutsideClick);
    // The portal can't be hydrated: it renders right after
    const hydrated = useHydrated();

    useEffect(() => {
      const content = contentRef.current;
      const portal = portalRef.current;
      if (!drawer.open || !hydrated || !content || !portal) return;

      const cleanups = [
        lockScroll(),
        hideOthers(portal),
        onDismiss({
          inside: () => [content],
          escape: () => closeOnEscapeRef.current,
          outside: () => closeOnOutsideClickRef.current,
          onDismiss: () => setOpenRef.current(false),
        }),
        // Last, so focus moves in after the rest of the page is inert
        trapFocus(content, { initialFocus: initialFocusRef.current?.(), opener: openerRef.current }),
      ];
      return () => {
        for (const cleanup of cleanups.reverse()) cleanup();
      };
    }, [drawer.open, hydrated, setOpenRef, initialFocusRef, openerRef, closeOnEscapeRef, closeOnOutsideClickRef]);

    // Stays mounted, data-state="closed", while the exit animation plays
    const { present, state } = usePresence(drawer.open, contentRef);
    if (!present || !hydrated) return null;

    return createPortal(
      <div ref={portalRef}>
        <div
          aria-hidden="true"
          data-state={state}
          data-slot="drawer-overlay"
          {...variantData(variants)}
          className={slotClass(slots, "overlay", variants)}
        />
        <div
          {...props}
          ref={composedRef}
          id={drawer.contentId}
          role="dialog"
          aria-modal={drawer.open ? "true" : undefined}
          aria-labelledby={drawer.hasTitle && !props["aria-label"] ? drawer.titleId : undefined}
          aria-describedby={drawer.hasDescription ? drawer.descriptionId : undefined}
          tabIndex={-1}
          data-state={state}
          data-slot="drawer-content"
          {...variantData(variants)}
          className={slotClass(slots, "content", variants, className)}
        >
          {children}
        </div>
      </div>,
      document.body,
    );
  },
);
DrawerContent.displayName = "DrawerContent";

export const DrawerTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => {
    const { titleId, setHasTitle } = useDrawer("DrawerTitle");
    useEffect(() => {
      setHasTitle(true);
      return () => setHasTitle(false);
    }, [setHasTitle]);
    return (
      <h2
        {...props}
        ref={ref}
        id={titleId}
        data-slot="drawer-title"
        className={slotClass(slots, "title", {}, className)}
      />
    );
  },
);
DrawerTitle.displayName = "DrawerTitle";

export const DrawerDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => {
    const { descriptionId, setHasDescription } = useDrawer("DrawerDescription");
    useEffect(() => {
      setHasDescription(true);
      return () => setHasDescription(false);
    }, [setHasDescription]);
    return (
      <p
        {...props}
        ref={ref}
        id={descriptionId}
        data-slot="drawer-description"
        className={slotClass(slots, "description", {}, className)}
      />
    );
  },
);
DrawerDescription.displayName = "DrawerDescription";

export const DrawerFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      {...props}
      ref={ref}
      data-slot="drawer-footer"
      className={slotClass(slots, "footer", {}, className)}
    />
  ),
);
DrawerFooter.displayName = "DrawerFooter";

export const DrawerClose = forwardRef<HTMLButtonElement, TriggerProps>(
  ({ onClick, ...props }, ref) => {
    const { setOpen } = useDrawer("DrawerClose");
    return (
      <DrawerButton
        {...props}
        ref={ref}
        fallbackVariant="secondary"
        fallbackSlot="drawer-close"
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(false);
        }}
      />
    );
  },
);
DrawerClose.displayName = "DrawerClose";
