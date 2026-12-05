<script setup lang="ts">
import { computed, normalizeClass, provide, useAttrs, useId } from "vue";
import { useControllableState } from "@defied/prism-vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";
import { SubmenuKey, usePanel } from "./context";

export interface SidebarSubmenuProps {
  open?: boolean;
  defaultOpen?: boolean;
}

/** An entry that discloses nested links (the disclosure pattern: a button with `aria-expanded`). */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<SidebarSubmenuProps>(), { open: undefined, defaultOpen: false });
const emit = defineEmits<{ "update:open": [open: boolean]; openChange: [open: boolean] }>();

const attrs = useAttrs();
const panel = usePanel("SidebarSubmenu");
const open = useControllableState({
  value: () => props.open,
  defaultValue: props.defaultOpen,
  onChange: (next) => {
    emit("update:open", next);
    emit("openChange", next);
  },
});
const shown = computed(() => open.value && !panel.rail.value);

provide(SubmenuKey, {
  open: shown,
  setOpen: (next) => {
    open.value = next;
  },
  contentId: `${useId()}-sidebar-submenu`,
});

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    "data-slot": "sidebar-item",
    "data-state": shown.value ? "open" : "closed",
    class: slotClass(slots, "item", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <li v-bind="rootAttrs()"><slot /></li>
</template>
