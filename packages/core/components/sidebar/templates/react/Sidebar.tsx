"use client";

import {
  cloneElement,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type LiHTMLAttributes,
  type MouseEvent,
  type MutableRefObject,
  type ReactElement,
  type ReactNode,
} from "react";
import { resolveSlotChild, Slot, useCollapse, useComposedRefs, useControllableState } from "@defied/prism-react";
import { lockScroll, onDismiss, slotClass, trapFocus, variantData, type StyleSlots } from "@defied/prism-core";
import { IconButton, type IconButtonProps } from "./IconButton";
import { Tooltip, TooltipContent, TooltipTrigger } from "./Tooltip";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = {{STYLE_SLOTS}};

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** A ref that always holds the latest `value`, for effects and handlers to read. */
function useLatest<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useIsomorphicLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}

type Side = "left" | "right";
type Collapsible = "rail" | "offcanvas" | "none";
type SidebarState = "expanded" | "collapsed" | "open" | "closed";

interface LayoutContextValue {
  /** Below `collapseBelow`: the sidebar is a modal panel. */
  mobile: boolean;
  /** Desktop collapse as requested (a `collapsible="none"` sidebar ignores it). */
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  /** The mobile panel is shown (only ever true while mobile). */
  open: boolean;
  setOpen: (open: boolean) => void;
  sidebarId: string;
  /** Every mounted `SidebarTrigger`: all of them count as inside the open panel. */
  triggersRef: MutableRefObject<Set<HTMLElement>>;
  /** The trigger used last, which gets focus back when the panel closes. */
  lastTriggerRef: MutableRefObject<HTMLElement | null>;
  collapsible: Collapsible;
  setCollapsible: (collapsible: Collapsible) => void;
}

const LayoutContext = createContext<LayoutContextValue | null>(null);

function useLayout(part: string): LayoutContextValue {
  const context = useContext(LayoutContext);
  if (!context) throw new Error(`<${part}> must be used inside <SidebarLayout>.`);
  return context;
}

interface PanelContextValue {
  /** Collapsed to icons: labels fade out and tooltips name each entry. */
  rail: boolean;
  side: Side;
  /** Leave the rail (a submenu trigger expands the sidebar). */
  expand: () => void;
  /** Following a link closes the mobile panel. */
  closePanel: () => void;
}

const PanelContext = createContext<PanelContextValue | null>(null);

function usePanel(part: string): PanelContextValue {
  const context = useContext(PanelContext);
  if (!context) throw new Error(`<${part}> must be used inside <Sidebar>.`);
  return context;
}

interface SubmenuContextValue {
  /** Open and visible (a rail shows every submenu closed). */
  open: boolean;
  setOpen: (open: boolean) => void;
  contentId: string;
}

const SubmenuContext = createContext<SubmenuContextValue | null>(null);

function useSubmenu(part: string): SubmenuContextValue {
  const context = useContext(SubmenuContext);
  if (!context) throw new Error(`<${part}> must be used inside <SidebarSubmenu>.`);
  return context;
}

/** True below `width` pixels. False during SSR and the first render, so markup matches. */
function useBelow(width: number): boolean {
  // What the media query said, and for which width
  const [measured, setMeasured] = useState({ width, below: false });
  useEffect(() => {
    if (width <= 0 || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(belowQuery(width));
    const update = () =>
      setMeasured((prev) =>
        prev.width === width && prev.below === query.matches ? prev : { width, below: query.matches },
      );
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [width]);
  if (width <= 0) return false;
  if (measured.width === width) return measured.below;
  // The width changed since it was measured (only after mount): ask now, so
  // another width's answer never shows for a commit
  return typeof window.matchMedia === "function" && window.matchMedia(belowQuery(width)).matches;
}

function belowQuery(width: number): string {
  return `(max-width: ${width - 0.02}px)`;
}

/** Returns focus to the trigger used last (or any mounted trigger). */
function focusTrigger(layout: LayoutContextValue) {
  const last = layout.lastTriggerRef.current;
  const target = last?.isConnected ? last : layout.triggersRef.current.values().next().value;
  target?.focus();
}

function sidebarState(
  layout: Pick<LayoutContextValue, "mobile" | "open" | "collapsed">,
  collapsible: Collapsible,
): SidebarState {
  if (layout.mobile) return layout.open ? "open" : "closed";
  return layout.collapsed && collapsible !== "none" ? "collapsed" : "expanded";
}

export interface SidebarLayoutProps extends HTMLAttributes<HTMLDivElement> {
  /** Desktop: the sidebar is collapsed to a rail, or off canvas. */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Below `collapseBelow`: the sidebar panel is shown. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Viewport width (px) below which the sidebar becomes a modal panel; 0 never does. */
  collapseBelow?: number;
}

/** The app shell: a `Sidebar` beside a `SidebarInset`, sharing collapse state with every `SidebarTrigger`. */
export const SidebarLayout = forwardRef<HTMLDivElement, SidebarLayoutProps>(
  (
    {
      collapsed: collapsedProp,
      defaultCollapsed = false,
      onCollapsedChange,
      open: openProp,
      defaultOpen = false,
      onOpenChange,
      collapseBelow = 768,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const [collapsed, setCollapsed] = useControllableState({
      value: collapsedProp,
      defaultValue: defaultCollapsed,
      onChange: onCollapsedChange,
    });
    const [open, setOpen] = useControllableState({ value: openProp, defaultValue: defaultOpen, onChange: onOpenChange });
    const [collapsible, setCollapsible] = useState<Collapsible>("rail");
    const mobile = useBelow(collapseBelow);
    const sidebarId = `${useId()}-sidebar`;
    const triggersRef = useRef(new Set<HTMLElement>());
    const lastTriggerRef = useRef<HTMLElement | null>(null);

    const setOpenRef = useLatest(setOpen);
    // Back to desktop: there is no panel left to have open. Only on a real
    // switch, so `defaultOpen` survives the first (always desktop) render
    const wasMobile = useRef(mobile);
    useEffect(() => {
      if (wasMobile.current && !mobile) setOpenRef.current(false);
      wasMobile.current = mobile;
    }, [mobile, setOpenRef]);

    const layout: LayoutContextValue = {
      mobile,
      collapsed,
      setCollapsed,
      open: mobile && open,
      setOpen,
      sidebarId,
      triggersRef,
      lastTriggerRef,
      collapsible,
      setCollapsible,
    };

    return (
      <LayoutContext.Provider value={layout}>
        <div
          {...props}
          ref={ref}
          data-slot="sidebar-layout"
          data-state={sidebarState({ mobile, open: mobile && open, collapsed }, collapsible)}
          className={slotClass(slots, "layout", {}, className)}
        >
          {children}
        </div>
      </LayoutContext.Provider>
    );
  },
);
SidebarLayout.displayName = "SidebarLayout";

export interface SidebarProps extends HTMLAttributes<HTMLDivElement> {
  /** Edge of the layout the sidebar sits on. */
  side?: Side;
  /** How it collapses on desktop: to an icon rail, fully off canvas, or not at all. */
  collapsible?: Collapsible;
}

/** Hides the sidebar from keyboard and assistive tech while it's off screen (set directly: React 18 and 19 disagree on `inert`). */
function useInert(ref: MutableRefObject<HTMLElement | null>, inert: boolean) {
  useEffect(() => {
    ref.current?.toggleAttribute("inert", inert);
  }, [ref, inert]);
}

/** The mobile panel is modal while it's shown. */
function useModal(ref: MutableRefObject<HTMLElement | null>, layout: LayoutContextValue) {
  const setOpenRef = useLatest(layout.setOpen);
  const layoutRef = useLatest(layout);
  const { open } = layout;
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const cleanups = [
      lockScroll(panel.ownerDocument),
      onDismiss({
        inside: () => [panel, ...layoutRef.current.triggersRef.current],
        onDismiss: (reason) => {
          setOpenRef.current(false);
          if (reason === "escape") focusTrigger(layoutRef.current);
        },
      }),
      trapFocus(panel),
    ];
    return () => {
      for (const cleanup of cleanups.reverse()) cleanup();
    };
  }, [open, ref, setOpenRef, layoutRef]);
}

/** Switching between desktop and mobile jumps instead of animating the sidebar across the screen. */
function useInstantSwitch(ref: MutableRefObject<HTMLElement | null>, mobile: boolean) {
  const first = useRef(true);
  useIsomorphicLayoutEffect(() => {
    const el = ref.current;
    if (first.current || !el) {
      first.current = false;
      return;
    }
    el.style.transition = "none";
    const frame = requestAnimationFrame(() => {
      el.style.transition = "";
    });
    return () => cancelAnimationFrame(frame);
  }, [mobile]);
}

/**
 * The sidebar. On desktop it collapses to a rail or off canvas; below the
 * layout's `collapseBelow` it's a modal panel (a dialog named by
 * `aria-label`, "Sidebar" by default) that `SidebarTrigger` slides in.
 */
export const Sidebar = forwardRef<HTMLDivElement, SidebarProps>(
  ({ side = "left", collapsible = "rail", "aria-label": ariaLabel, className, children, ...props }, ref) => {
    const layout = useLayout("Sidebar");
    const sidebarRef = useRef<HTMLDivElement | null>(null);
    const composedRef = useComposedRefs(ref, sidebarRef);
    const variants = { side, collapsible };
    const state = sidebarState(layout, collapsible);
    const { setCollapsible, setCollapsed, setOpen, mobile } = layout;

    useEffect(() => setCollapsible(collapsible), [collapsible, setCollapsible]);
    useInert(sidebarRef, state === "closed" || (state === "collapsed" && collapsible === "offcanvas"));
    useModal(sidebarRef, layout);
    useInstantSwitch(sidebarRef, mobile);

    const panel: PanelContextValue = {
      rail: state === "collapsed" && collapsible === "rail",
      side,
      expand: () => setCollapsed(false),
      closePanel: () => {
        if (!mobile) return;
        setOpen(false);
        // Not left on a link inside the now-hidden panel
        focusTrigger(layout);
      },
    };
    const dialog = state === "open";

    return (
      <PanelContext.Provider value={panel}>
        {mobile && (
          <div
            aria-hidden="true"
            data-slot="sidebar-overlay"
            data-state={dialog ? "open" : "closed"}
            {...variantData(variants)}
            className={slotClass(slots, "overlay", variants)}
          />
        )}
        <div
          {...props}
          ref={composedRef}
          id={layout.sidebarId}
          {...(dialog ? { role: "dialog", "aria-modal": true, "aria-label": ariaLabel ?? "Sidebar" } : {})}
          data-slot="sidebar"
          data-state={state}
          {...variantData(variants)}
          className={slotClass(slots, "root", variants, className)}
        >
          {children}
        </div>
      </PanelContext.Provider>
    );
  },
);
Sidebar.displayName = "Sidebar";

export type SidebarHeaderProps = HTMLAttributes<HTMLDivElement>;

/** The top of the sidebar: product or team switcher, search. */
export const SidebarHeader = forwardRef<HTMLDivElement, SidebarHeaderProps>(({ className, ...props }, ref) => (
  <div {...props} ref={ref} data-slot="sidebar-header" className={slotClass(slots, "header", {}, className)} />
));
SidebarHeader.displayName = "SidebarHeader";

export type SidebarContentProps = HTMLAttributes<HTMLElement>;

/** The navigation landmark (named "Sidebar" unless you pass `aria-label`); scrolls when it overflows. */
export const SidebarContent = forwardRef<HTMLElement, SidebarContentProps>(({ className, ...props }, ref) => {
  const label = props["aria-label"] ?? (props["aria-labelledby"] ? undefined : "Sidebar");
  return (
    <nav
      {...props}
      ref={ref}
      aria-label={label}
      data-slot="sidebar-content"
      className={slotClass(slots, "content", {}, className)}
    />
  );
});
SidebarContent.displayName = "SidebarContent";

export type SidebarFooterProps = HTMLAttributes<HTMLDivElement>;

/** The bottom of the sidebar: account, settings. */
export const SidebarFooter = forwardRef<HTMLDivElement, SidebarFooterProps>(({ className, ...props }, ref) => (
  <div {...props} ref={ref} data-slot="sidebar-footer" className={slotClass(slots, "footer", {}, className)} />
));
SidebarFooter.displayName = "SidebarFooter";

const GroupContext = createContext<{ labelId: string; setHasLabel: (has: boolean) => void } | null>(null);

export type SidebarGroupProps = HTMLAttributes<HTMLDivElement>;

/** A titled section of the navigation, labelled by its `SidebarGroupLabel`. */
export const SidebarGroup = forwardRef<HTMLDivElement, SidebarGroupProps>(({ className, ...props }, ref) => {
  const labelId = `${useId()}-sidebar-group-label`;
  const [hasLabel, setHasLabel] = useState(false);
  return (
    <GroupContext.Provider value={{ labelId, setHasLabel }}>
      {/* biome-ignore lint/a11y/useSemanticElements: a <fieldset> is a form control group; this groups navigation links */}
      <div
        role="group"
        aria-labelledby={hasLabel && !props["aria-label"] ? labelId : undefined}
        {...props}
        ref={ref}
        data-slot="sidebar-group"
        className={slotClass(slots, "group", {}, className)}
      />
    </GroupContext.Provider>
  );
});
SidebarGroup.displayName = "SidebarGroup";

export type SidebarGroupLabelProps = HTMLAttributes<HTMLDivElement>;

/** The group's title; fades out in the rail but still names the group. */
export const SidebarGroupLabel = forwardRef<HTMLDivElement, SidebarGroupLabelProps>(({ className, ...props }, ref) => {
  const group = useContext(GroupContext);
  const setHasLabel = group?.setHasLabel;
  useEffect(() => {
    if (!setHasLabel) return;
    setHasLabel(true);
    return () => setHasLabel(false);
  }, [setHasLabel]);
  return (
    <div
      id={group?.labelId}
      {...props}
      ref={ref}
      data-slot="sidebar-group-label"
      className={slotClass(slots, "groupLabel", {}, className)}
    />
  );
});
SidebarGroupLabel.displayName = "SidebarGroupLabel";

export type SidebarMenuProps = HTMLAttributes<HTMLUListElement>;

/** A list of `SidebarItem`s and `SidebarSubmenu`s. */
export const SidebarMenu = forwardRef<HTMLUListElement, SidebarMenuProps>(({ className, ...props }, ref) => (
  <ul {...props} ref={ref} data-slot="sidebar-menu" className={slotClass(slots, "menu", {}, className)} />
));
SidebarMenu.displayName = "SidebarMenu";

export type SidebarItemProps = LiHTMLAttributes<HTMLLIElement>;

/** An entry holding a single `SidebarLink` (or any control). */
export const SidebarItem = forwardRef<HTMLLIElement, SidebarItemProps>(({ className, ...props }, ref) => (
  <li {...props} ref={ref} data-slot="sidebar-item" className={slotClass(slots, "item", {}, className)} />
));
SidebarItem.displayName = "SidebarItem";

/** In the rail, a tooltip names the entry its faded label no longer shows. */
function railTooltip(panel: PanelContextValue, label: ReactNode, element: ReactElement) {
  if (!panel.rail) return element;
  return (
    <Tooltip openDelay={300}>
      <TooltipTrigger asChild>{element}</TooltipTrigger>
      <TooltipContent side={panel.side === "left" ? "right" : "left"}>{label}</TooltipContent>
    </Tooltip>
  );
}

function entryContent(icon: ReactNode, label: ReactNode, end?: ReactNode) {
  return (
    <>
      {icon != null && (
        <span data-part="icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span data-part="label">{label}</span>
      {end}
    </>
  );
}

export interface SidebarLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  /** Render your own link (e.g. Next.js `Link`) instead of an `<a>`; icon, label and badge go inside it. */
  asChild?: boolean;
  /** Marks the link as the current page (`aria-current="page"`). */
  active?: boolean;
  /** A decorative icon before the label; the only thing showing in the rail. */
  icon?: ReactNode;
  /** A count or status after the label. */
  badge?: ReactNode;
}

/** A navigation link. Following it closes the mobile panel. */
export const SidebarLink = forwardRef<HTMLAnchorElement, SidebarLinkProps>(
  ({ asChild = false, active = false, icon, badge, className, children, onClick, ...props }, ref) => {
    const panel = usePanel("SidebarLink");
    const shared = {
      ...props,
      "aria-current": active ? ("page" as const) : props["aria-current"],
      "data-slot": "sidebar-link",
      className: slotClass(slots, "link", {}, className),
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (!event.defaultPrevented) panel.closePanel();
      },
    };
    const end = badge != null ? <span data-part="badge">{badge}</span> : null;
    const slotted = asChild ? resolveSlotChild(children) : null;
    if (isValidElement(slotted)) {
      const child = slotted as ReactElement<{ children?: ReactNode }>;
      const label = child.props.children;
      return railTooltip(
        panel,
        label,
        <Slot {...(shared as HTMLAttributes<HTMLElement>)} ref={ref as never}>
          {cloneElement(child, {}, entryContent(icon, label, end))}
        </Slot>,
      );
    }
    return railTooltip(
      panel,
      children,
      <a {...shared} ref={ref}>
        {entryContent(icon, children, end)}
      </a>,
    );
  },
);
SidebarLink.displayName = "SidebarLink";

export interface SidebarSubmenuProps extends LiHTMLAttributes<HTMLLIElement> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** An entry that discloses nested links (the disclosure pattern: a button with `aria-expanded`). */
export const SidebarSubmenu = forwardRef<HTMLLIElement, SidebarSubmenuProps>(
  ({ open: openProp, defaultOpen = false, onOpenChange, className, children, ...props }, ref) => {
    const panel = usePanel("SidebarSubmenu");
    const [open, setOpen] = useControllableState({ value: openProp, defaultValue: defaultOpen, onChange: onOpenChange });
    const shown = open && !panel.rail;
    const contentId = `${useId()}-sidebar-submenu`;
    return (
      <SubmenuContext.Provider value={{ open: shown, setOpen, contentId }}>
        <li
          {...props}
          ref={ref}
          data-slot="sidebar-item"
          data-state={shown ? "open" : "closed"}
          className={slotClass(slots, "item", {}, className)}
        >
          {children}
        </li>
      </SubmenuContext.Provider>
    );
  },
);
SidebarSubmenu.displayName = "SidebarSubmenu";

const ChevronIcon = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m6 4 4 4-4 4" />
  </svg>
);

export interface SidebarSubmenuTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** A decorative icon before the label; the only thing showing in the rail. */
  icon?: ReactNode;
}

/** Opens and closes its submenu. In the rail, it expands the sidebar and opens the submenu. */
export const SidebarSubmenuTrigger = forwardRef<HTMLButtonElement, SidebarSubmenuTriggerProps>(
  ({ type = "button", icon, className, children, onClick, ...props }, ref) => {
    const panel = usePanel("SidebarSubmenuTrigger");
    const submenu = useSubmenu("SidebarSubmenuTrigger");
    const buttonRef = useRef<HTMLButtonElement | null>(null);
    const composedRef = useComposedRefs(ref, buttonRef);
    // Leaving the rail unwraps the tooltip and remounts the button: keep focus on it
    const refocus = useRef(false);
    useEffect(() => {
      if (panel.rail || !refocus.current) return;
      refocus.current = false;
      buttonRef.current?.focus();
    }, [panel.rail]);
    const chevron = (
      <span data-part="chevron" aria-hidden="true">
        <ChevronIcon />
      </span>
    );
    return railTooltip(
      panel,
      children,
      <button
        {...props}
        ref={composedRef}
        type={type}
        aria-expanded={submenu.open}
        aria-controls={submenu.open ? submenu.contentId : undefined}
        data-slot="sidebar-submenu-trigger"
        className={slotClass(slots, "submenuTrigger", {}, className)}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          if (panel.rail) {
            refocus.current = event.currentTarget === event.currentTarget.ownerDocument.activeElement;
            panel.expand();
            submenu.setOpen(true);
          } else {
            submenu.setOpen(!submenu.open);
          }
        }}
      >
        {entryContent(icon, children, chevron)}
      </button>,
    );
  },
);
SidebarSubmenuTrigger.displayName = "SidebarSubmenuTrigger";

export type SidebarSubmenuContentProps = HTMLAttributes<HTMLUListElement>;

/** The nested `SidebarItem`s. Rendered while its submenu is open (and while it collapses shut). */
export const SidebarSubmenuContent = forwardRef<HTMLUListElement, SidebarSubmenuContentProps>(
  ({ className, ...props }, ref) => {
    const submenu = useSubmenu("SidebarSubmenuContent");
    const listRef = useRef<HTMLUListElement | null>(null);
    const composedRef = useComposedRefs(ref, listRef);
    const { present, state } = useCollapse(submenu.open, listRef);
    if (!present) return null;
    return (
      <ul
        {...props}
        ref={composedRef}
        id={submenu.contentId}
        data-slot="sidebar-submenu-content"
        data-state={state}
        className={slotClass(slots, "submenuContent", {}, className)}
      />
    );
  },
);
SidebarSubmenuContent.displayName = "SidebarSubmenuContent";

export interface SidebarTriggerProps extends Omit<IconButtonProps, "aria-label"> {
  "aria-label"?: string;
}

/**
 * Collapses and expands the sidebar on desktop; opens and closes the panel
 * below the breakpoint. Hidden on desktop when the sidebar can't collapse.
 */
export const SidebarTrigger = forwardRef<HTMLButtonElement, SidebarTriggerProps>(
  ({ "aria-label": label = "Toggle sidebar", variant = "ghost", className, children, onClick, ...props }, ref) => {
    const layout = useLayout("SidebarTrigger");
    const { triggersRef, lastTriggerRef } = layout;
    // Registered while rendered, so every trigger counts as inside the open panel
    const node = useRef<HTMLButtonElement | null>(null);
    const register = useCallback(
      (button: HTMLButtonElement | null) => {
        const previous = node.current;
        if (previous && previous !== button) {
          triggersRef.current.delete(previous);
          if (lastTriggerRef.current === previous) lastTriggerRef.current = null;
        }
        node.current = button;
        if (button) triggersRef.current.add(button);
      },
      [triggersRef, lastTriggerRef],
    );
    const composedRef = useComposedRefs(ref, register);
    const expanded = layout.mobile ? layout.open : layout.collapsible === "none" || !layout.collapsed;
    // Not rendered rather than `hidden`: a component's `display` would override the attribute
    if (!layout.mobile && layout.collapsible === "none") return null;
    return (
      <IconButton
        data-slot="sidebar-trigger"
        {...props}
        ref={composedRef}
        variant={variant}
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={layout.sidebarId}
        className={slotClass(slots, "trigger", {}, className)}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          lastTriggerRef.current = event.currentTarget;
          if (layout.mobile) layout.setOpen(!layout.open);
          else layout.setCollapsed(!layout.collapsed);
        }}
      >
        {children ?? (
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <rect x="2" y="2.5" width="12" height="11" rx="2" />
            <path d="M6.5 2.5v11" />
          </svg>
        )}
      </IconButton>
    );
  },
);
SidebarTrigger.displayName = "SidebarTrigger";

export type SidebarInsetProps = HTMLAttributes<HTMLDivElement>;

/** The page beside the sidebar. Put your `<main>` inside. */
export const SidebarInset = forwardRef<HTMLDivElement, SidebarInsetProps>(({ className, ...props }, ref) => (
  <div {...props} ref={ref} data-slot="sidebar-inset" className={slotClass(slots, "inset", {}, className)} />
));
SidebarInset.displayName = "SidebarInset";
