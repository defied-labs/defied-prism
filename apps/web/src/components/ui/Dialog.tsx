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
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type MutableRefObject,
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
  zoomOriginVars,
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
    "base": "fixed z-(--prism-z-modal) inset-0 [margin:auto] [height:fit-content] box-border [width:calc(100vw_-_2_*_var(--prism-space-4))] [max-height:calc(100dvh_-_2_*_var(--prism-space-4))] overflow-y-auto flex flex-col gap-prism-4 p-prism-6 rounded-prism-lg border border-solid border-prism-border bg-prism-bg text-prism-fg shadow-prism-lg font-prism-sans [animation:prism-zoom-in_var(--prism-duration-normal)_var(--prism-easing-emphasized)] data-[state=closed]:[animation:prism-zoom-out_var(--prism-duration-fast)_var(--prism-easing-exit)_forwards] data-[state=closed]:pointer-events-none focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:var(--prism-focus-ring-offset)]",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:max-w-[24rem]",
        "md": "data-[size=md]:max-w-[32rem]",
        "lg": "data-[size=lg]:max-w-[42rem]",
        "xl": "data-[size=xl]:max-w-[56rem]",
        "full": "data-[size=full]:[max-width:none]"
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
    "base": "flex flex-wrap justify-end gap-prism-2",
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

interface DialogContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Remembers the DialogTrigger that is opening the dialog; the content grows out of it. */
  setTrigger: (trigger: HTMLElement | null) => void;
  /** What opened the dialog, for focus to return to. */
  opener: HTMLElement | null;
  /** Zoom-origin custom properties for the current (or last) open. */
  origin: Record<string, string> | null;
  contentId: string;
  titleId: string;
  descriptionId: string;
  hasTitle: boolean;
  setHasTitle: (value: boolean) => void;
  hasDescription: boolean;
  setHasDescription: (value: boolean) => void;
}

const DialogContext = createContext<DialogContextValue | null>(null);

function useDialog(part: string): DialogContextValue {
  const context = useContext(DialogContext);
  if (!context) throw new Error(`<${part}> must be used inside <Dialog>.`);
  return context;
}

export interface DialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: ReactNode;
}

export function Dialog({ open: openProp, defaultOpen = false, onOpenChange, children }: DialogProps) {
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [hasTitle, setHasTitle] = useState(false);
  const [hasDescription, setHasDescription] = useState(false);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [origin, setOrigin] = useState<Record<string, string> | null>(null);
  const [wasOpen, setWasOpen] = useState(false);
  const id = useId();

  // Grow out of whatever opened the dialog: the trigger, else the focused
  // element (controlled opens). Captured while rendering the open, before
  // anything commits, so an autoFocus field inside can't have taken focus
  // yet; kept until the next open so it shrinks back into the same point.
  // Focus returns to it too.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      // Nothing focused (e.g. a keyboard shortcut) leaves <body> active: no
      // origin then, so it falls back to a centred scale-in
      const focused =
        typeof document === "undefined" || document.activeElement === document.body
          ? null
          : (document.activeElement as HTMLElement | null);
      setOpener(trigger ?? focused);
      setOrigin(zoomOriginVars(trigger ?? focused));
      setTrigger(null);
    }
  }

  return (
    <DialogContext.Provider
      value={{
        open,
        setOpen,
        setTrigger,
        opener,
        origin,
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
    </DialogContext.Provider>
  );
}

interface TriggerProps extends ButtonProps {
  /** Render your own element (a link, an icon, a menu item) instead of a Prism Button. */
  asChild?: boolean;
}

interface DialogButtonProps extends TriggerProps {
  fallbackVariant: ButtonProps["variant"];
  fallbackSlot: string;
}

const DialogButton = forwardRef<HTMLButtonElement, DialogButtonProps>(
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
DialogButton.displayName = "DialogButton";

export const DialogTrigger = forwardRef<HTMLButtonElement, TriggerProps>(
  ({ onClick, ...props }, ref) => {
    const { open, setOpen, setTrigger, contentId } = useDialog("DialogTrigger");
    return (
      <DialogButton
        {...props}
        ref={ref}
        fallbackVariant="outline"
        fallbackSlot="dialog-trigger"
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
DialogTrigger.displayName = "DialogTrigger";

export interface DialogContentProps extends HTMLAttributes<HTMLDivElement> {
  size?: "sm" | "md" | "lg" | "xl" | "full";
  /** Use "alertdialog" for confirmations that interrupt the user. */
  role?: "dialog" | "alertdialog";
  /** Close when clicking outside (default: true for dialog, false for alertdialog). */
  closeOnOutsideClick?: boolean;
  /** Close on Escape (default true). */
  closeOnEscape?: boolean;
  /** Element to focus on open; defaults to the first focusable element. */
  initialFocus?: () => HTMLElement | null;
  /**
   * Drop the content's own recipe styles (position, size, padding, animation)
   * and keep only `className`: for components that restyle the modal shell.
   */
  unstyled?: boolean;
  /** Extra attributes for the overlay (`className` is merged, `data-slot` wins). */
  overlayProps?: HTMLAttributes<HTMLDivElement> & { "data-slot"?: string };
}

export const DialogContent = forwardRef<HTMLDivElement, DialogContentProps>(
  (
    {
      size = "md",
      role = "dialog",
      closeOnOutsideClick = role !== "alertdialog",
      closeOnEscape = true,
      initialFocus,
      unstyled = false,
      overlayProps,
      className,
      style,
      children,
      ...props
    },
    ref,
  ) => {
    const dialog = useDialog("DialogContent");
    const contentRef = useRef<HTMLDivElement>(null);
    const portalRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, contentRef);
    const variants = { size };

    const setOpenRef = useLatest(dialog.setOpen);
    const initialFocusRef = useLatest(initialFocus);
    const openerRef = useLatest(dialog.opener);
    // Read when a dismissal happens: re-running the effect below for a changed
    // prop would move focus back to the start while the user is typing
    const closeOnEscapeRef = useLatest(closeOnEscape);
    const closeOnOutsideClickRef = useLatest(closeOnOutsideClick);
    // The portal can't be hydrated: it renders right after
    const hydrated = useHydrated();

    useEffect(() => {
      const content = contentRef.current;
      const portal = portalRef.current;
      if (!dialog.open || !hydrated || !content || !portal) return;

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
    }, [dialog.open, hydrated, setOpenRef, initialFocusRef, openerRef, closeOnEscapeRef, closeOnOutsideClickRef]);

    // Stays mounted, data-state="closed", while the exit animation plays
    const { present, state } = usePresence(dialog.open, contentRef);
    if (!present || !hydrated) return null;

    return createPortal(
      <div ref={portalRef}>
        <div
          {...overlayProps}
          aria-hidden="true"
          data-state={state}
          data-slot={overlayProps?.["data-slot"] ?? "dialog-overlay"}
          {...variantData(variants)}
          className={slotClass(slots, "overlay", variants, overlayProps?.className)}
        />
        {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: role is always "dialog" or "alertdialog", both of which support aria-modal */}
        <div
          {...props}
          ref={composedRef}
          id={dialog.contentId}
          role={role}
          aria-modal={dialog.open ? "true" : undefined}
          aria-labelledby={dialog.hasTitle && !props["aria-label"] ? dialog.titleId : undefined}
          aria-describedby={dialog.hasDescription ? dialog.descriptionId : undefined}
          tabIndex={-1}
          // A value the consumer passes in `style` wins over the origin
          style={{ ...dialog.origin, ...style } as CSSProperties}
          data-state={state}
          data-slot={(props as { "data-slot"?: string })["data-slot"] ?? "dialog-content"}
          {...(unstyled ? {} : variantData(variants))}
          className={unstyled ? className : slotClass(slots, "content", variants, className)}
        >
          {children}
        </div>
      </div>,
      document.body,
    );
  },
);
DialogContent.displayName = "DialogContent";

export const DialogTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => {
    const { titleId, setHasTitle } = useDialog("DialogTitle");
    useEffect(() => {
      setHasTitle(true);
      return () => setHasTitle(false);
    }, [setHasTitle]);
    return (
      <h2
        {...props}
        ref={ref}
        id={titleId}
        data-slot="dialog-title"
        className={slotClass(slots, "title", {}, className)}
      />
    );
  },
);
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = forwardRef<HTMLParagraphElement, HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => {
    const { descriptionId, setHasDescription } = useDialog("DialogDescription");
    useEffect(() => {
      setHasDescription(true);
      return () => setHasDescription(false);
    }, [setHasDescription]);
    return (
      <p
        {...props}
        ref={ref}
        id={descriptionId}
        data-slot="dialog-description"
        className={slotClass(slots, "description", {}, className)}
      />
    );
  },
);
DialogDescription.displayName = "DialogDescription";

export const DialogFooter = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      {...props}
      ref={ref}
      data-slot="dialog-footer"
      className={slotClass(slots, "footer", {}, className)}
    />
  ),
);
DialogFooter.displayName = "DialogFooter";

export const DialogClose = forwardRef<HTMLButtonElement, TriggerProps>(
  ({ onClick, ...props }, ref) => {
    const { setOpen } = useDialog("DialogClose");
    return (
      <DialogButton
        {...props}
        ref={ref}
        fallbackVariant="secondary"
        fallbackSlot="dialog-close"
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) setOpen(false);
        }}
      />
    );
  },
);
DialogClose.displayName = "DialogClose";
