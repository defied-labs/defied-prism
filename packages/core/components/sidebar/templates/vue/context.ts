import { inject, type ComputedRef, type InjectionKey, type Ref } from "vue";

export type Side = "left" | "right";
export type Collapsible = "rail" | "offcanvas" | "none";
export type SidebarState = "expanded" | "collapsed" | "open" | "closed";

export interface LayoutContext {
  /** Below `collapseBelow`: the sidebar is a modal panel. */
  mobile: Ref<boolean>;
  /** Desktop collapse as requested (a `collapsible="none"` sidebar ignores it). */
  collapsed: ComputedRef<boolean>;
  setCollapsed: (collapsed: boolean) => void;
  /** The mobile panel is shown (only ever true while mobile). */
  open: ComputedRef<boolean>;
  setOpen: (open: boolean) => void;
  sidebarId: string;
  /** Every mounted `SidebarTrigger`: all of them count as inside the open panel. */
  triggers: Set<HTMLElement>;
  /** The trigger used last, which gets focus back when the panel closes. */
  lastTrigger: { current: HTMLElement | null };
  collapsible: Ref<Collapsible>;
}

export interface PanelContext {
  /** Collapsed to icons: labels fade out and tooltips name each entry. */
  rail: ComputedRef<boolean>;
  side: ComputedRef<Side>;
  /** Leave the rail (a submenu trigger expands the sidebar). */
  expand: () => void;
  /** Following a link closes the mobile panel. */
  closePanel: () => void;
}

export interface GroupContext {
  labelId: string;
  hasLabel: Ref<boolean>;
}

export interface SubmenuContext {
  /** Open and visible (a rail shows every submenu closed). */
  open: ComputedRef<boolean>;
  setOpen: (open: boolean) => void;
  contentId: string;
}

export const LayoutKey: InjectionKey<LayoutContext> = Symbol("SidebarLayout");
export const PanelKey: InjectionKey<PanelContext> = Symbol("Sidebar");
export const GroupKey: InjectionKey<GroupContext> = Symbol("SidebarGroup");
export const SubmenuKey: InjectionKey<SubmenuContext> = Symbol("SidebarSubmenu");

export function useLayout(part: string): LayoutContext {
  const context = inject(LayoutKey, null);
  if (!context) throw new Error(`<${part}> must be used inside <SidebarLayout>.`);
  return context;
}

export function usePanel(part: string): PanelContext {
  const context = inject(PanelKey, null);
  if (!context) throw new Error(`<${part}> must be used inside <Sidebar>.`);
  return context;
}

export function useSubmenu(part: string): SubmenuContext {
  const context = inject(SubmenuKey, null);
  if (!context) throw new Error(`<${part}> must be used inside <SidebarSubmenu>.`);
  return context;
}

/** Returns focus to the trigger used last (or any mounted trigger). */
export function focusTrigger(layout: LayoutContext) {
  const last = layout.lastTrigger.current;
  const target = last?.isConnected ? last : layout.triggers.values().next().value;
  target?.focus();
}

export function sidebarState(layout: LayoutContext, collapsible: Collapsible): SidebarState {
  if (layout.mobile.value) return layout.open.value ? "open" : "closed";
  return layout.collapsed.value && collapsible !== "none" ? "collapsed" : "expanded";
}

/** A template ref on a component (IconButton, Slot) or element, resolved to its element. */
export function elementOf(target: unknown): HTMLElement | null {
  const el = (target as { $el?: unknown } | null)?.$el ?? target;
  return el instanceof HTMLElement ? el : null;
}
