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
  type AnimationEvent,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
} from "react";
import { useComposedRefs, useControllableState } from "@defied/prism-react";
import { nextIndex, slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "grid gap-prism-3 font-prism-sans",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:[grid-template-columns:minmax(0,_1fr)] data-[orientation=horizontal]:[grid-template-rows:auto_1fr]",
        "vertical": "data-[orientation=vertical]:[grid-template-columns:auto_minmax(0,_1fr)] data-[orientation=vertical]:[grid-template-rows:minmax(0,_1fr)]"
      },
      "motion": {
        "slide": "data-[motion=slide]:data-sliding:[overflow-x:clip] data-[motion=slide]:data-sliding:[overflow-y:clip] data-[motion=slide]:data-sliding:[overflow-clip-margin:4px]"
      }
    }
  },
  "list": {
    "base": "[grid-area:1_/_1] relative [isolation:isolate] flex gap-prism-1",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:flex-row",
        "vertical": "data-[orientation=vertical]:flex-col"
      },
      "variant": {
        "line": "data-[variant=line]:[box-shadow:inset_0_-1px_0_0_var(--prism-color-border)]",
        "pills": "data-[variant=pills]:shadow-none"
      }
    }
  },
  "indicator": {
    "base": "absolute [top:0] [left:0] [z-index:-1] pointer-events-none [transition:transform_var(--prism-duration-normal)_var(--prism-easing-standard),_width_var(--prism-duration-normal)_var(--prism-easing-standard),_height_var(--prism-duration-normal)_var(--prism-easing-standard)]",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:[--prism-tabs-indicator:inset_0_-2px_0_0]",
        "vertical": "data-[orientation=vertical]:[--prism-tabs-indicator:inset_2px_0_0_0]"
      },
      "variant": {
        "line": "data-[variant=line]:[border-radius:0] data-[variant=line]:bg-transparent data-[variant=line]:[box-shadow:var(--prism-tabs-indicator)_var(--prism-color-primary)]",
        "pills": "data-[variant=pills]:rounded-prism-md data-[variant=pills]:bg-prism-muted data-[variant=pills]:shadow-none"
      }
    }
  },
  "highlight": {
    "base": "absolute [top:0] [left:0] [z-index:-1] pointer-events-none bg-prism-muted [opacity:0.6] [transition:transform_var(--prism-duration-normal)_var(--prism-easing-standard),_width_var(--prism-duration-normal)_var(--prism-easing-standard),_height_var(--prism-duration-normal)_var(--prism-easing-standard),_opacity_var(--prism-duration-fast)_var(--prism-easing-standard)] data-[state=closed]:[opacity:0]",
    "variants": {
      "variant": {
        "line": "data-[variant=line]:rounded-prism-sm",
        "pills": "data-[variant=pills]:rounded-prism-md"
      }
    }
  },
  "trigger": {
    "base": "inline-flex items-center justify-center gap-prism-2 border-0 bg-transparent text-prism-muted-fg [font-family:inherit] font-prism-medium leading-prism-tight whitespace-nowrap cursor-pointer [transition:color_var(--prism-duration-fast)_var(--prism-easing-standard),_background-color_var(--prism-duration-fast)_var(--prism-easing-standard),_box-shadow_var(--prism-duration-fast)_var(--prism-easing-standard)] enabled:not-aria-disabled:hover:text-prism-fg aria-selected:text-prism-fg focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:var(--prism-focus-ring-offset)] disabled:opacity-(--prism-opacity-disabled) disabled:cursor-not-allowed",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:[--prism-tabs-indicator:inset_0_-2px_0_0]",
        "vertical": "data-[orientation=vertical]:[--prism-tabs-indicator:inset_2px_0_0_0]"
      },
      "variant": {
        "line": "data-[variant=line]:[border-radius:0] data-[variant=line]:aria-selected:[box-shadow:var(--prism-tabs-indicator)_var(--prism-tabs-selected,_var(--prism-color-primary))]",
        "pills": "data-[variant=pills]:rounded-prism-md data-[variant=pills]:aria-selected:[background:var(--prism-tabs-selected,_var(--prism-color-muted))]"
      },
      "size": {
        "sm": "data-[size=sm]:min-h-(--prism-control-sm) data-[size=sm]:px-prism-3 data-[size=sm]:text-prism-sm",
        "md": "data-[size=md]:min-h-(--prism-control-md) data-[size=md]:px-prism-4 data-[size=md]:text-prism-sm"
      }
    }
  },
  "panel": {
    "base": "[min-width:0] rounded-prism-sm focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:var(--prism-focus-ring-offset)]",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:[grid-area:2_/_1]",
        "vertical": "data-[orientation=vertical]:[grid-area:1_/_2]"
      },
      "motion": {
        "cross-fade": "data-[motion=cross-fade]:[transition:opacity_var(--prism-duration-normal)_var(--prism-easing-standard)] data-[motion=cross-fade]:data-[state=inactive]:[opacity:0] data-[motion=cross-fade]:data-[state=inactive]:[transition:opacity_var(--prism-duration-normal)_var(--prism-easing-standard),_visibility_var(--prism-duration-normal)_var(--prism-easing-standard)]",
        "slide": "data-[motion=slide]:[--prism-swap-outset:calc(var(--prism-focus-ring-width)_+_var(--prism-focus-ring-offset))] data-[motion=slide]:data-[swap=enter]:[animation:prism-swap-in_var(--prism-duration-slow)_var(--prism-easing-standard)] data-[motion=slide]:data-[swap=exit]:[animation:prism-swap-out_var(--prism-duration-slow)_var(--prism-easing-standard)]"
      }
    }
  }
});

type Orientation = "horizontal" | "vertical";

/** cross-fade: panels fade; slide: they slide toward the new tab; none: instant. */
type Motion = "cross-fade" | "slide" | "none";

interface TabsContextValue {
  value: string | undefined;
  select: (value: string) => void;
  baseId: string;
  orientation: Orientation;
  activationMode: "automatic" | "manual";
  variants: { orientation: Orientation; variant: string; size: string; motion: Motion };
  /** Which way the last change moved: forward = to a later tab. */
  direction: Direction | undefined;
  /** The change whose panels are sliding right now (null at rest). */
  slide: Slide | null;
}

type Direction = "forward" | "backward";

/** A slide in progress: the panel sliding out (none if it interrupted another), and which way. */
interface Slide {
  from: string | null;
  direction: Direction;
}

/** Ends a slide if its animationend never arrives (e.g. inside a hidden ancestor). */
const SLIDE_FALLBACK_MS = 2000;

/** This Tabs' entering panel, unless it runs no slide (animations reset, keyframes missing). */
function enteringPanel(root: HTMLElement): HTMLElement | undefined {
  const panel = Array.from(root.querySelectorAll<HTMLElement>('[data-swap="enter"]')).find(
    (el) => el.closest('[data-slot="tabs"]') === root,
  );
  if (!panel || typeof panel.getAnimations !== "function") return panel;
  const slides = panel
    .getAnimations()
    .some((animation) => (animation as { animationName?: string }).animationName === "prism-swap-in");
  return slides ? panel : undefined;
}

const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs(part: string): TabsContextValue {
  const context = useContext(TabsContext);
  if (!context) throw new Error(`<${part}> must be used inside <Tabs>.`);
  return context;
}

const idFor = (baseId: string, kind: "tab" | "panel", value: string) =>
  `${baseId}-${kind}-${value.replace(/\s+/g, "-")}`;

const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

export interface TabsProps extends Omit<HTMLAttributes<HTMLDivElement>, "defaultValue" | "dir"> {
  /** Selected tab (controlled). */
  value?: string;
  /** Initially selected tab (uncontrolled). */
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  orientation?: Orientation;
  /** automatic: arrow keys select; manual: arrow keys move focus, Enter/Space select. */
  activationMode?: "automatic" | "manual";
  variant?: "line" | "pills";
  size?: "sm" | "md";
  /** How panels change: cross-fade (default), slide toward the selected tab, or none. */
  motion?: Motion;
}

export const Tabs = forwardRef<HTMLDivElement, TabsProps>(
  (
    {
      value: valueProp,
      defaultValue,
      onValueChange,
      orientation = "horizontal",
      activationMode = "automatic",
      variant = "line",
      size = "md",
      motion = "cross-fade",
      className,
      children,
      onAnimationEnd,
      ...props
    },
    ref,
  ) => {
    const [value, select] = useControllableState<string | undefined>({
      value: valueProp,
      defaultValue,
      onChange: (next) => next !== undefined && onValueChange?.(next),
    });
    const variants = { orientation, variant, size, motion };
    const rootRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, rootRef);

    // Tab order says which way a change moved (data-direction), so slide
    // motion moves the panels that way. Only the two panels a change swaps
    // are translated, and only until the new one's slide ends: at rest
    // nothing sticks out of the root.
    const [direction, setDirection] = useState<Direction>();
    const [slideState, setSlide] = useState<Slide | null>(null);
    const slide = motion === "slide" ? slideState : null;
    const previous = useRef(value);
    useIsomorphicLayoutEffect(() => {
      const root = rootRef.current;
      if (!root) return;
      const order = Array.from(root.querySelectorAll<HTMLElement>('[role="tab"]'))
        .filter((tab) => tab.closest('[data-slot="tabs"]') === root)
        .map((tab) => tab.dataset.value ?? "");
      const last = previous.current;
      const from = last == null ? -1 : order.indexOf(last);
      const to = value == null ? -1 : order.indexOf(value);
      previous.current = value;
      if (last == null || from === -1 || to === -1 || from === to) return;
      const moved: Direction = to > from ? "forward" : "backward";
      setDirection(moved);
      if (motion !== "slide") return;
      // Interrupting a slide: the half-entered panel just goes (restarting its
      // keyframes from the far side would make it jump); the new one slides in
      setSlide({ from: slide ? null : last, direction: moved });
    });
    // Leaving slide motion drops a slide in progress, so it can't replay later
    if (motion !== "slide" && slideState !== null) setSlide(null);
    useEffect(() => {
      if (!slide) return;
      const root = rootRef.current;
      if (root && !enteringPanel(root)) {
        setSlide(null);
        return;
      }
      const timer = setTimeout(() => setSlide(null), SLIDE_FALLBACK_MS);
      return () => clearTimeout(timer);
    }, [slide]);

    const settle = (event: AnimationEvent<HTMLDivElement>) => {
      onAnimationEnd?.(event);
      const panel = event.target as HTMLElement;
      // The entering panel of this Tabs (not a nested one) finished sliding in
      if (
        event.animationName === "prism-swap-in" &&
        panel.getAttribute("data-swap") === "enter" &&
        panel.closest('[data-slot="tabs"]') === rootRef.current
      ) {
        setSlide(null);
      }
    };

    return (
      <TabsContext.Provider
        value={{ value, select, baseId: useId(), orientation, activationMode, variants, direction, slide }}
      >
        <div
          {...props}
          ref={composedRef}
          data-slot="tabs"
          data-direction={direction}
          data-sliding={slide ? "" : undefined}
          onAnimationEnd={settle}
          {...variantData(variants)}
          className={slotClass(slots, "root", variants, className)}
        >
          {children}
        </div>
      </TabsContext.Provider>
    );
  },
);
Tabs.displayName = "Tabs";

type Box = { x: number; y: number; width: number; height: number };

/** A tab's box within the list, or null before layout (or in tests). */
function measure(list: HTMLElement | null, value: string | null | undefined): Box | null {
  if (!list || value == null) return null;
  const tab = Array.from(list.querySelectorAll<HTMLElement>('[role="tab"]')).find(
    (el) => el.dataset.value === value,
  );
  if (!tab || (!tab.offsetWidth && !tab.offsetHeight)) return null;
  return { x: tab.offsetLeft, y: tab.offsetTop, width: tab.offsetWidth, height: tab.offsetHeight };
}

const boxStyle = (box: Box): CSSProperties => ({
  width: box.width,
  height: box.height,
  transform: `translate(${box.x}px, ${box.y}px)`,
});

export const TabList = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, style, children, onKeyDown, onPointerOver, onPointerLeave, ...props }, ref) => {
    const { value, orientation, activationMode, select, variants } = useTabs("TabList");
    const listRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, listRef);

    // Thumbs that slide between tabs: the selected indicator, and a subtle
    // highlight that follows the pointer and returns to the selection
    const [hovered, setHovered] = useState<string | null>(null);
    const [boxes, setBoxes] = useState<{ selected: Box | null; hovered: Box | null }>({
      selected: null,
      hovered: null,
    });
    useIsomorphicLayoutEffect(() => {
      const list = listRef.current;
      const update = () =>
        setBoxes({ selected: measure(list, value), hovered: measure(list, hovered ?? value) });
      update();
      const view = list?.ownerDocument.defaultView;
      if (!list || !view || !("ResizeObserver" in view)) return;
      const observer = new view.ResizeObserver(update);
      observer.observe(list);
      for (const tab of list.querySelectorAll('[role="tab"]')) observer.observe(tab);
      return () => observer.disconnect();
    }, [value, hovered]);

    // With no selected tab, keep the first enabled tab reachable by keyboard
    // biome-ignore lint/correctness/useExhaustiveDependencies: `value` is a deliberate re-run trigger (tabs' tabIndex is re-rendered when the selection changes)
    useEffect(() => {
      const tabs = Array.from(
        listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [],
      );
      if (tabs.some((tab) => tab.tabIndex === 0)) return;
      const first = tabs.find((tab) => !tab.disabled);
      if (first) first.tabIndex = 0;
    }, [value]);

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented) return;
      const tabs = Array.from(
        event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
      );
      const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
      if (current === -1) return;
      const next = nextIndex(event.key, current, tabs.length, {
        orientation,
        isDisabled: (i) => tabs[i]?.disabled ?? true,
      });
      const tab = next === null ? undefined : tabs[next];
      if (!tab) return;
      event.preventDefault();
      tab.focus();
      if (activationMode === "automatic" && tab.dataset.value) select(tab.dataset.value);
    };

    const thumb = (name: string) => ({
      "aria-hidden": true,
      "data-slot": `tabs-${name}`,
      ...variantData(variants),
      className: slotClass(slots, name, variants),
    });

    return (
      <div
        {...props}
        ref={composedRef}
        role="tablist"
        aria-orientation={orientation}
        data-slot="tabs-list"
        {...variantData(variants)}
        className={slotClass(slots, "list", variants, className)}
        // Once measured, the indicator replaces the selected tab's own styling
        style={boxes.selected ? { ...style, "--prism-tabs-selected": "transparent" } as CSSProperties : style}
        onKeyDown={handleKeyDown}
        onPointerOver={(event) => {
          onPointerOver?.(event);
          const tab = (event.target as Element).closest<HTMLButtonElement>('[role="tab"]');
          if (tab && !tab.disabled && tab.dataset.value) setHovered(tab.dataset.value);
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event);
          setHovered(null);
        }}
      >
        {boxes.hovered && (
          <span
            {...thumb("highlight")}
            data-state={hovered !== null ? "open" : "closed"}
            style={boxStyle(boxes.hovered)}
          />
        )}
        {boxes.selected && <span {...thumb("indicator")} style={boxStyle(boxes.selected)} />}
        {children}
      </div>
    );
  },
);
TabList.displayName = "TabList";

export interface TabProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value"> {
  value: string;
}

export const Tab = forwardRef<HTMLButtonElement, TabProps>(
  ({ value, className, disabled, onClick, ...props }, ref) => {
    const tabs = useTabs("Tab");
    const selected = tabs.value === value;

    return (
      <button
        {...props}
        ref={ref}
        type="button"
        role="tab"
        id={idFor(tabs.baseId, "tab", value)}
        aria-selected={selected}
        aria-controls={idFor(tabs.baseId, "panel", value)}
        // Roving tabindex: only the selected tab is in the tab order
        tabIndex={selected ? 0 : -1}
        disabled={disabled}
        data-value={value}
        data-state={selected ? "active" : "inactive"}
        data-slot="tabs-trigger"
        {...variantData(tabs.variants)}
        className={slotClass(slots, "trigger", tabs.variants, className)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented && !disabled) tabs.select(value);
        }}
      />
    );
  },
);
Tab.displayName = "Tab";

export interface TabPanelProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
}

export const TabPanel = forwardRef<HTMLDivElement, TabPanelProps>(
  ({ value, className, style, ...props }, ref) => {
    const tabs = useTabs("TabPanel");
    const selected = tabs.value === value;
    const panelRef = useRef<HTMLDivElement>(null);
    const composedRef = useComposedRefs(ref, panelRef);

    // Inactive panels stay in layout (all panels share one grid cell, so the
    // region keeps the size of the largest) but are invisible and inert
    useIsomorphicLayoutEffect(() => {
      panelRef.current?.toggleAttribute("inert", !selected);
    }, [selected]);

    // Sliding in from the side the tabs moved toward, or out the other way
    const forward = tabs.slide?.direction === "forward";
    const swap = !tabs.slide ? undefined : selected ? "enter" : tabs.slide.from === value ? "exit" : undefined;
    const slideX = swap === "enter" ? (forward ? 1 : -1) : swap === "exit" ? (forward ? -1 : 1) : undefined;

    return (
      <div
        {...props}
        ref={composedRef}
        role="tabpanel"
        id={idFor(tabs.baseId, "panel", value)}
        aria-labelledby={idFor(tabs.baseId, "tab", value)}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: APG tabs pattern: a tabpanel is focusable so panels without focusable content are reachable
        tabIndex={0}
        aria-hidden={selected ? undefined : true}
        data-state={selected ? "active" : "inactive"}
        data-direction={tabs.direction}
        data-swap={swap}
        data-slot="tabs-panel"
        style={{
          ...style,
          ...(slideX === undefined ? null : { "--prism-swap-x": slideX }),
          // The exiting panel inherits visibility while it slides out, so a
          // hidden ancestor still hides it
          ...(selected || swap === "exit" ? null : { visibility: "hidden" }),
        } as CSSProperties}
        {...variantData(tabs.variants)}
        className={slotClass(slots, "panel", tabs.variants, className)}
      />
    );
  },
);
TabPanel.displayName = "TabPanel";
