import { inject, type ComputedRef, type InjectionKey, type Ref } from "vue";
import type { Collection, CollectionRecord } from "@defied/prism-vue";

export type Orientation = "horizontal" | "vertical";

/** cross-fade: panels fade; slide: they slide toward the new tab; none: instant. */
export type Motion = "cross-fade" | "slide" | "none";

export type TabEntry = CollectionRecord<{ id: string; value: string; disabled?: boolean }>;

export interface TabsContextValue {
  value: Readonly<Ref<string | undefined>>;
  select: (value: string) => void;
  baseId: string;
  orientation: ComputedRef<Orientation>;
  activationMode: ComputedRef<"automatic" | "manual">;
  variants: ComputedRef<{ orientation: Orientation; variant: string; size: string; motion: Motion }>;
  /** Registered tabs in DOM order. */
  tabs: Collection<TabEntry>;
  /** Which way the last change moved: forward = to a later tab. */
  direction: Readonly<Ref<Direction | undefined>>;
  /** The change whose panels are sliding right now (null at rest). */
  slide: Readonly<Ref<Slide | null>>;
}

export type Direction = "forward" | "backward";

/** A slide in progress: the panel sliding out (none if it interrupted another), and which way. */
export interface Slide {
  from: string | null;
  direction: Direction;
}

export const TabsContext: InjectionKey<TabsContextValue> = Symbol("PrismTabs");

export function useTabs(part: string): TabsContextValue {
  const context = inject(TabsContext, null);
  if (!context) throw new Error(`<${part}> must be used inside <Tabs>.`);
  return context;
}

export const idFor = (baseId: string, kind: "tab" | "panel", value: string) =>
  `${baseId}-${kind}-${value.replace(/\s+/g, "-")}`;
