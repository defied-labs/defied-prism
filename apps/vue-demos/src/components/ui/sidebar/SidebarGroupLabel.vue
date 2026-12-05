<script setup lang="ts">
import { inject, normalizeClass, onBeforeUnmount, onMounted, useAttrs } from "vue";
import { slotClass } from "@defied/prism-core";
import { slots } from "./styles";
import { GroupKey } from "./context";

/** The group's title; fades out in the rail but still names the group. */
defineOptions({ inheritAttrs: false });

const attrs = useAttrs();
const group = inject(GroupKey, null);
onMounted(() => {
  if (group) group.hasLabel.value = true;
});
onBeforeUnmount(() => {
  if (group) group.hasLabel.value = false;
});

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    id: group?.labelId,
    ...rest,
    "data-slot": "sidebar-group-label",
    class: slotClass(slots, "groupLabel", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <div v-bind="rootAttrs()"><slot /></div>
</template>
