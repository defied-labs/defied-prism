<script setup lang="ts">
import { normalizeClass, normalizeStyle, useAttrs } from "vue";
import { slotClass, variantData } from "@defied/prism-core";
import { idFor, useTabs } from "./context";
import { slots } from "./styles";

export interface TabPanelProps {
  value: string;
}

defineOptions({ inheritAttrs: false });
const props = defineProps<TabPanelProps>();

const attrs = useAttrs();
const ctx = useTabs("TabPanel");

// Read in the render, so attribute changes re-render the panel
const rootAttrs = () => {
  const { class: className, style, ...rest } = attrs;
  const selected = ctx.value.value === props.value;
  const variants = ctx.variants.value;
  // Sliding in from the side the tabs moved toward, or out the other way
  const slide = ctx.slide.value;
  const forward = slide?.direction === "forward";
  const swap = !slide ? undefined : selected ? "enter" : slide.from === props.value ? "exit" : undefined;
  const slideX = swap === "enter" ? (forward ? 1 : -1) : swap === "exit" ? (forward ? -1 : 1) : undefined;
  return {
    ...rest,
    // Inactive panels stay in layout (all panels share one grid cell, so the
    // region keeps the size of the largest) but are invisible and inert
    style: [
      normalizeStyle(style),
      {
        ...(slideX === undefined ? null : { "--prism-swap-x": slideX }),
        // The exiting panel inherits visibility while it slides out, so a
        // hidden ancestor still hides it
        ...(selected || swap === "exit" ? null : { visibility: "hidden" }),
      },
    ],
    role: "tabpanel",
    id: idFor(ctx.baseId, "panel", props.value),
    "aria-labelledby": idFor(ctx.baseId, "tab", props.value),
    tabindex: 0,
    "aria-hidden": selected ? undefined : true,
    inert: selected ? undefined : true,
    "data-state": selected ? "active" : "inactive",
    "data-direction": ctx.direction.value,
    "data-swap": swap,
    "data-slot": "tabs-panel",
    ...variantData(variants),
    class: slotClass(slots, "panel", variants, normalizeClass(className)),
  };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
