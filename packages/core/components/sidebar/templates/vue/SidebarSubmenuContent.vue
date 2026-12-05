<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";
import { useSubmenu } from "./context";

/** The nested `SidebarItem`s. Rendered only while its submenu is open. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const submenu = useSubmenu("SidebarSubmenuContent");

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    id: submenu.contentId,
    "data-slot": "sidebar-submenu-content",
    class: slotClass(slots, "submenuContent", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <ul v-if="submenu.open.value" v-bind="rootAttrs()"><slot /></ul>
</template>
