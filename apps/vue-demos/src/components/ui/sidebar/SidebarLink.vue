<script setup lang="ts">
import { normalizeClass, onMounted, onUpdated, ref, useAttrs, type AnchorHTMLAttributes } from "vue";
import { Slot } from "@defied/prism-vue";
import { slotClass } from "@defied/prism-core";
import SidebarRailTooltip from "./SidebarRailTooltip.vue";
import { slots } from "./styles";
import { elementOf, usePanel } from "./context";

export interface SidebarLinkProps {
  /**
   * Render your own link (e.g. a router link) instead of an <a>. Put the
   * `data-part` spans (icon, label, badge) inside it yourself.
   */
  asChild?: boolean;
  /** Marks the link as the current page (`aria-current="page"`). */
  active?: boolean;
  /** A count or status after the label; or use the `badge` slot. */
  badge?: string | number;
}

/**
 * A navigation link. Following it closes the mobile panel. The `icon` slot
 * puts a decorative icon before the label: the only thing showing in the rail.
 */
defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<SidebarLinkProps>(), { asChild: false, active: false, badge: undefined });
const emit = defineEmits<{ click: [event: MouseEvent] }>();

const attrs = useAttrs();
const panel = usePanel("SidebarLink");

// With asChild the label lives inside your link: the rail tooltip reads its text instead of rendering the link twice
const childRef = ref<unknown>(null);
const childLabel = ref("");
const readLabel = () => {
  const el = elementOf(childRef.value);
  const text = (el?.querySelector('[data-part="label"]') ?? el)?.textContent ?? "";
  if (text !== childLabel.value) childLabel.value = text;
};
onMounted(readLabel);
onUpdated(readLabel);

function onClick(event: MouseEvent) {
  emit("click", event);
  if (!event.defaultPrevented) panel.closePanel();
}

const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    "aria-current": props.active ? "page" : (rest["aria-current"] as AnchorHTMLAttributes["aria-current"]),
    "data-slot": "sidebar-link",
    class: slotClass(slots, "link", {}, normalizeClass(className)),
  };
};
</script>

<template>
  <SidebarRailTooltip>
    <Slot v-if="props.asChild" ref="childRef" v-bind="rootAttrs()" @click="onClick"><slot /></Slot>
    <a v-else v-bind="rootAttrs()" @click="onClick">
      <span v-if="$slots.icon" data-part="icon" aria-hidden="true"><slot name="icon" /></span>
      <span data-part="label"><slot /></span>
      <span v-if="props.badge != null || $slots.badge" data-part="badge">
        <slot name="badge">{{ props.badge }}</slot>
      </span>
    </a>
    <template #label>
      <template v-if="props.asChild">{{ childLabel }}</template>
      <slot v-else />
    </template>
  </SidebarRailTooltip>
</template>
