<script setup lang="ts">
import { computed, nextTick, normalizeClass, onBeforeUnmount, onMounted, provide, ref, useAttrs, watch } from "vue";
import { lockScroll, onDismiss, slotClass, trapFocus, variantData } from "@defied/prism-core";
import { slots } from "./styles";
import { PanelKey, focusTrigger, sidebarState, useLayout, type Collapsible, type Side } from "./context";

export interface SidebarProps {
  /** Edge of the layout the sidebar sits on. */
  side?: Side;
  /** How it collapses on desktop: to an icon rail, fully off canvas, or not at all. */
  collapsible?: Collapsible;
}

/**
 * The sidebar. On desktop it collapses to a rail or off canvas; below the
 * layout's `collapseBelow` it's a modal panel (a dialog named by
 * `aria-label`, "Sidebar" by default) that `SidebarTrigger` slides in.
 */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<SidebarProps>(), { side: "left", collapsible: "rail" });

const attrs = useAttrs();
const layout = useLayout("Sidebar");
const sidebarEl = ref<HTMLElement | null>(null);

watch(
  () => props.collapsible,
  (next) => {
    layout.collapsible.value = next;
  },
  { immediate: true },
);

const state = computed(() => sidebarState(layout, props.collapsible));
const dialog = computed(() => state.value === "open");

provide(PanelKey, {
  rail: computed(() => state.value === "collapsed" && props.collapsible === "rail"),
  side: computed(() => props.side),
  expand: () => layout.setCollapsed(false),
  closePanel: () => {
    if (!layout.mobile.value) return;
    layout.setOpen(false);
    // Not left on a link inside the now-hidden panel
    focusTrigger(layout);
  },
});

// The mobile panel is modal while it's shown
let stopModal: (() => void) | undefined;
function applyModal(isOpen: boolean) {
  stopModal?.();
  stopModal = undefined;
  const panel = sidebarEl.value;
  if (!isOpen || !panel) return;
  const cleanups = [
    lockScroll(panel.ownerDocument),
    onDismiss({
      inside: () => [panel, ...layout.triggers],
      onDismiss: (reason) => {
        layout.setOpen(false);
        if (reason === "escape") focusTrigger(layout);
      },
    }),
    trapFocus(panel),
  ];
  stopModal = () => {
    for (const cleanup of cleanups.reverse()) cleanup();
  };
}
// Also on mount, for a sidebar that starts open
onMounted(() => applyModal(dialog.value));
watch(dialog, applyModal, { flush: "post" });

// Switching between desktop and mobile jumps instead of animating the sidebar across the screen
let frame = 0;
watch(
  layout.mobile,
  () => {
    const el = sidebarEl.value;
    if (!el) return;
    el.style.transition = "none";
    cancelAnimationFrame(frame);
    void nextTick(() => {
      frame = requestAnimationFrame(() => {
        el.style.transition = "";
      });
    });
  },
  { flush: "pre" },
);
onBeforeUnmount(() => {
  stopModal?.();
  cancelAnimationFrame(frame);
});

const variants = () => ({ side: props.side, collapsible: props.collapsible });
const overlayClass = () => slotClass(slots, "overlay", variants());

const rootAttrs = () => {
  const { class: className, "aria-label": ariaLabel, ...rest } = attrs;
  const hidden = state.value === "closed" || (state.value === "collapsed" && props.collapsible === "offcanvas");
  return {
    ...rest,
    id: layout.sidebarId,
    role: dialog.value ? "dialog" : undefined,
    "aria-modal": dialog.value ? true : undefined,
    "aria-label": dialog.value ? ((ariaLabel as string | undefined) ?? "Sidebar") : undefined,
    // Present or absent: Vue would render `inert="false"`, which still makes it inert
    inert: hidden ? true : undefined,
    "data-slot": "sidebar",
    "data-state": state.value,
    ...variantData(variants()),
    class: slotClass(slots, "root", variants(), normalizeClass(className)),
  };
};
</script>

<template>
  <div
    v-if="layout.mobile.value"
    aria-hidden="true"
    data-slot="sidebar-overlay"
    :data-state="dialog ? 'open' : 'closed'"
    v-bind="variantData(variants())"
    :class="overlayClass()"
  />
  <div ref="sidebarEl" v-bind="rootAttrs()"><slot /></div>
</template>
