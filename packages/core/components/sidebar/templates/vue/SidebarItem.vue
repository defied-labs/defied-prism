<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";

/** An entry holding a single `SidebarLink` (or any control). */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return { ...rest, "data-slot": "sidebar-item", class: slotClass(slots, "item", {}, normalizeClass(className)) };
};
</script>

<template>
  <li v-bind="rootAttrs()"><slot /></li>
</template>
