<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";

/** The bottom of the sidebar: account, settings. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return { ...rest, "data-slot": "sidebar-footer", class: slotClass(slots, "footer", {}, normalizeClass(className)) };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
