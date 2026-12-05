<script setup lang="ts">
import { normalizeClass, onBeforeUnmount, onMounted, onUpdated, ref, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { IconButton } from "../icon-button";
import { slots } from "./styles";
import { elementOf, useLayout } from "./context";

export interface SidebarTriggerProps {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive";
  size?: "xs" | "sm" | "md" | "lg" | "xl";
}

/**
 * Collapses and expands the sidebar on desktop; opens and closes the panel
 * below the breakpoint. Not rendered on desktop when the sidebar can't collapse.
 * Named "Toggle sidebar" unless `aria-label` is given.
 */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<SidebarTriggerProps>(), { variant: "ghost", size: "md" });
const emit = defineEmits<{ click: [event: MouseEvent] }>();

const attrs = useAttrs();
const layout = useLayout("SidebarTrigger");

// Registered while rendered, so every trigger counts as inside the open panel
const triggerRef = ref<unknown>(null);
let registered: HTMLElement | null = null;
const sync = () => {
  const el = elementOf(triggerRef.value);
  if (registered && registered !== el) {
    layout.triggers.delete(registered);
    if (layout.lastTrigger.current === registered) layout.lastTrigger.current = null;
  }
  registered = el;
  if (el) layout.triggers.add(el);
};
onMounted(sync);
onUpdated(sync);
onBeforeUnmount(() => {
  triggerRef.value = null;
  sync();
});

function onClick(event: MouseEvent) {
  emit("click", event);
  if (event.defaultPrevented) return;
  layout.lastTrigger.current = event.currentTarget as HTMLElement;
  if (layout.mobile.value) layout.setOpen(!layout.open.value);
  else layout.setCollapsed(!layout.collapsed.value);
}

// Not rendered rather than `hidden`: a component's `display` would override the attribute
const shown = () => layout.mobile.value || layout.collapsible.value !== "none";

const triggerAttrs = () => {
  const { class: className, ...rest } = attrs;
  const expanded = layout.mobile.value
    ? layout.open.value
    : layout.collapsible.value === "none" || !layout.collapsed.value;
  return {
    "data-slot": "sidebar-trigger",
    ...rest,
    "aria-label": (rest["aria-label"] as string | undefined) ?? "Toggle sidebar",
    "aria-expanded": expanded ? "true" : "false",
    "aria-controls": layout.sidebarId,
    class: slotClass(slots, "trigger", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <IconButton v-if="shown()" ref="triggerRef" v-bind="triggerAttrs()" :variant="props.variant" :size="props.size" @click="onClick">
    <slot>
      <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true" focusable="false">
        <rect x="2" y="2.5" width="12" height="11" rx="2" />
        <path d="M6.5 2.5v11" />
      </svg>
    </slot>
  </IconButton>
</template>
