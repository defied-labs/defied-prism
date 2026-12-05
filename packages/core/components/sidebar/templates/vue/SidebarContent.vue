<script setup lang="ts">
import { normalizeClass, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";

/** The navigation landmark (named "Sidebar" unless you pass `aria-label`); scrolls when it overflows. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    "aria-label": (rest["aria-label"] as string | undefined) ?? (rest["aria-labelledby"] ? undefined : "Sidebar"),
    "data-slot": "sidebar-content",
    class: slotClass(slots, "content", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <nav v-bind="rootAttrs()"><slot /></nav>
</template>
