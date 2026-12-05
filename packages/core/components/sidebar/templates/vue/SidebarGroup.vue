<script setup lang="ts">
import { normalizeClass, provide, ref, useAttrs, useId } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";
import { GroupKey } from "./context";

/** A titled section of the navigation, labelled by its `SidebarGroupLabel`. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const labelId = `${useId()}-sidebar-group-label`;
const hasLabel = ref(false);
provide(GroupKey, { labelId, hasLabel });

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    role: "group",
    "aria-labelledby": hasLabel.value && !rest["aria-label"] ? labelId : undefined,
    ...rest,
    "data-slot": "sidebar-group",
    class: slotClass(slots, "group", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
