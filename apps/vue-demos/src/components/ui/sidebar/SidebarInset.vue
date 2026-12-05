<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";

/** The page beside the sidebar. Put your `<main>` inside. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return { ...rest, "data-slot": "sidebar-inset", class: slotClass(slots, "inset", {}, normalizeClass(className)) };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
