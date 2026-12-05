<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";

/** A list of `SidebarItem`s and `SidebarSubmenu`s. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return { ...rest, "data-slot": "sidebar-menu", class: slotClass(slots, "menu", {}, normalizeClass(className)) };
};
</script>

<template>
  <ul v-bind="rootAttrs()"><slot /></ul>
</template>
