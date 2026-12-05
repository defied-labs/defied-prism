<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";

/** The top of the sidebar: product or team switcher, search. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return { ...rest, "data-slot": "sidebar-header", class: slotClass(slots, "header", {}, normalizeClass(className)) };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
