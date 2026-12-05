<script setup lang="ts">
import { nextTick, normalizeClass, ref, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import SidebarRailTooltip from "./SidebarRailTooltip.vue";
import { slots } from "./styles";
import { usePanel, useSubmenu } from "./context";

/**
 * Opens and closes its submenu. In the rail, it expands the sidebar and
 * opens the submenu. The `icon` slot puts a decorative icon before the label.
 */
defineOptions({ inheritAttrs: false });

const emit = defineEmits<{ click: [event: MouseEvent] }>();

const attrs = useAttrs();
const panel = usePanel("SidebarSubmenuTrigger");
const submenu = useSubmenu("SidebarSubmenuTrigger");

const buttonEl = ref<HTMLButtonElement | null>(null);

function onClick(event: MouseEvent) {
  emit("click", event);
  if (event.defaultPrevented) return;
  if (panel.rail.value) {
    const target = event.currentTarget as HTMLElement;
    const refocus = target === target.ownerDocument.activeElement;
    panel.expand();
    submenu.setOpen(true);
    // Leaving the rail unwraps the tooltip and remounts the button: keep focus on it
    if (refocus) void nextTick(() => buttonEl.value?.focus());
  } else {
    submenu.setOpen(!submenu.open.value);
  }
}

const triggerAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    type: "button" as const,
    ...rest,
    "aria-expanded": submenu.open.value,
    "aria-controls": submenu.open.value ? submenu.contentId : undefined,
    "data-slot": "sidebar-submenu-trigger",
    class: slotClass(slots, "submenuTrigger", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <SidebarRailTooltip>
    <button ref="buttonEl" v-bind="triggerAttrs()" @click="onClick">
      <span v-if="$slots.icon" data-part="icon" aria-hidden="true"><slot name="icon" /></span>
      <span data-part="label"><slot /></span>
      <span data-part="chevron" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
          <path d="m6 4 4 4-4 4" />
        </svg>
      </span>
    </button>
    <template #label><slot /></template>
  </SidebarRailTooltip>
</template>
