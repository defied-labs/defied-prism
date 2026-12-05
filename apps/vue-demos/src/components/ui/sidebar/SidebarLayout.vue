<script setup lang="ts">
import { computed, normalizeClass, onBeforeUnmount, onMounted, provide, ref, useAttrs, useId, watch } from "vue";
import { useControllableState } from "@defied/prism-vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";
import { LayoutKey, sidebarState, type Collapsible, type LayoutContext } from "./context";

export interface SidebarLayoutProps {
  /** Desktop: the sidebar is collapsed to a rail, or off canvas. */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  /** Below `collapseBelow`: the sidebar panel is shown. */
  open?: boolean;
  defaultOpen?: boolean;
  /** Viewport width (px) below which the sidebar becomes a modal panel; 0 never does. */
  collapseBelow?: number;
}

/** The app shell: a `Sidebar` beside a `SidebarInset`, sharing collapse state with every `SidebarTrigger`. */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<SidebarLayoutProps>(), {
  collapsed: undefined,
  defaultCollapsed: false,
  open: undefined,
  defaultOpen: false,
  collapseBelow: 768,
});
const emit = defineEmits<{
  "update:collapsed": [collapsed: boolean];
  collapsedChange: [collapsed: boolean];
  "update:open": [open: boolean];
  openChange: [open: boolean];
}>();

const attrs = useAttrs();
const collapsed = useControllableState({
  value: () => props.collapsed,
  defaultValue: props.defaultCollapsed,
  onChange: (next) => {
    emit("update:collapsed", next);
    emit("collapsedChange", next);
  },
});
const open = useControllableState({
  value: () => props.open,
  defaultValue: props.defaultOpen,
  onChange: (next) => {
    emit("update:open", next);
    emit("openChange", next);
  },
});

// Desktop during SSR and the first render, so markup matches
const mobile = ref(false);
let stopQuery: (() => void) | undefined;
function watchViewport(width: number) {
  stopQuery?.();
  stopQuery = undefined;
  if (width <= 0 || typeof window.matchMedia !== "function") {
    mobile.value = false;
    return;
  }
  const query = window.matchMedia(`(max-width: ${width - 0.02}px)`);
  const update = () => {
    mobile.value = query.matches;
  };
  update();
  query.addEventListener("change", update);
  stopQuery = () => query.removeEventListener("change", update);
}
onMounted(() => watchViewport(props.collapseBelow));
watch(() => props.collapseBelow, watchViewport);
onBeforeUnmount(() => stopQuery?.());

// Back to desktop: there is no panel left to have open (a watcher skips the first render, so `defaultOpen` survives)
watch(mobile, (isMobile) => {
  if (!isMobile) open.value = false;
});

const layout: LayoutContext = {
  mobile,
  collapsed: computed(() => collapsed.value),
  setCollapsed: (next) => {
    collapsed.value = next;
  },
  open: computed(() => mobile.value && open.value),
  setOpen: (next) => {
    open.value = next;
  },
  sidebarId: `${useId()}-sidebar`,
  triggers: new Set<HTMLElement>(),
  lastTrigger: { current: null },
  collapsible: ref<Collapsible>("rail"),
};
provide(LayoutKey, layout);

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    "data-slot": "sidebar-layout",
    "data-state": sidebarState(layout, layout.collapsible.value),
    class: slotClass(slots, "layout", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
