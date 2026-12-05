<script setup lang="ts">
import { normalizeClass, ref, useAttrs } from "vue";
import { useCollapse } from "@defied/prism-vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";
import { useSubmenu } from "./context";

/** The nested `SidebarItem`s. Rendered while its submenu is open (and while it collapses shut). */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const submenu = useSubmenu("SidebarSubmenuContent");
const listEl = ref<HTMLUListElement | null>(null);
const { present, state } = useCollapse(() => submenu.open.value, listEl);

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    id: submenu.contentId,
    "data-slot": "sidebar-submenu-content",
    "data-state": state.value,
    class: slotClass(slots, "submenuContent", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <ul v-if="present" ref="listEl" v-bind="rootAttrs()"><slot /></ul>
</template>
