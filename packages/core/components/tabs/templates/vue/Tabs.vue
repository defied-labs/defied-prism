<script setup lang="ts">
import { computed, normalizeClass, provide, ref, useAttrs, useId, watch } from "vue";
import { useCollection, useControllableState } from "@defied/prism-vue";
import { slotClass, variantData } from "@defied/prism-core";
import { TabsContext, type Direction, type Motion, type Orientation, type Slide, type TabEntry } from "./context";
import { slots } from "./styles";

export interface TabsProps {
  /** Selected tab (v-model). */
  modelValue?: string;
  /** Selected tab (controlled); the React-style alias of `modelValue`. */
  value?: string;
  /** Initially selected tab (uncontrolled). */
  defaultValue?: string;
  orientation?: Orientation;
  /** automatic: arrow keys select; manual: arrow keys move focus, Enter/Space select. */
  activationMode?: "automatic" | "manual";
  variant?: "line" | "pills";
  size?: "sm" | "md";
  /** How panels change: cross-fade (default), slide toward the selected tab, or none. */
  motion?: Motion;
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<TabsProps>(), {
  modelValue: undefined,
  value: undefined,
  defaultValue: undefined,
  orientation: "horizontal",
  activationMode: "automatic",
  variant: "line",
  size: "md",
  motion: "cross-fade",
});

const emit = defineEmits<{
  "update:modelValue": [value: string];
  valueChange: [value: string];
}>();

const attrs = useAttrs();
const value = useControllableState<string | undefined>({
  value: () => (props.modelValue !== undefined ? props.modelValue : props.value),
  defaultValue: props.defaultValue,
  onChange: (next) => {
    if (next === undefined) return;
    emit("update:modelValue", next);
    emit("valueChange", next);
  },
});
const variants = computed(() => ({
  orientation: props.orientation,
  variant: props.variant,
  size: props.size,
  motion: props.motion,
}));

const tabs = useCollection<TabEntry>();

// Tab order says which way a change moved (data-direction), so slide motion
// moves the panels that way. Only the two panels a change swaps are
// translated, and only until the new one's slide ends: at rest nothing sticks
// out of the root.
const direction = ref<Direction>();
const slideState = ref<Slide | null>(null);
const slide = computed(() => (props.motion === "slide" ? slideState.value : null));
watch(value, (to, from) => {
  const values = tabs.items.value.map((tab) => tab.value);
  const a = from == null ? -1 : values.indexOf(from);
  const b = to == null ? -1 : values.indexOf(to);
  if (from == null || a === -1 || b === -1 || a === b) return;
  const moved: Direction = b > a ? "forward" : "backward";
  direction.value = moved;
  if (props.motion !== "slide") return;
  // Interrupting a slide: the half-entered panel just goes (restarting its
  // keyframes from the far side would make it jump); the new one slides in
  slideState.value = { from: slide.value ? null : from, direction: moved };
});

// Leaving slide motion drops a slide in progress, so it can't replay later
watch(
  () => props.motion,
  (motion) => {
    if (motion !== "slide") slideState.value = null;
  },
);

const root = ref<HTMLElement | null>(null);

/** This Tabs' entering panel, unless it runs no slide (animations reset, keyframes missing). */
function enteringPanel(el: HTMLElement): HTMLElement | undefined {
  const panel = Array.from(el.querySelectorAll<HTMLElement>('[data-swap="enter"]')).find(
    (candidate) => candidate.closest('[data-slot="tabs"]') === el,
  );
  if (!panel || typeof panel.getAnimations !== "function") return panel;
  const slides = panel
    .getAnimations()
    .some((animation) => (animation as { animationName?: string }).animationName === "prism-swap-in");
  return slides ? panel : undefined;
}

// Ends a slide if its animationend never arrives (e.g. inside a hidden ancestor)
const SLIDE_FALLBACK_MS = 2000;
watch(
  slide,
  (current, _previous, onCleanup) => {
    if (!current) return;
    if (root.value && !enteringPanel(root.value)) {
      slideState.value = null;
      return;
    }
    const timer = setTimeout(() => {
      slideState.value = null;
    }, SLIDE_FALLBACK_MS);
    onCleanup(() => clearTimeout(timer));
  },
  // After the render, so the entering panel is marked
  { flush: "post" },
);

function settle(event: AnimationEvent) {
  const panel = event.target as HTMLElement;
  const self = event.currentTarget as HTMLElement;
  // The entering panel of this Tabs (not a nested one) finished sliding in
  if (
    event.animationName === "prism-swap-in" &&
    panel.getAttribute("data-swap") === "enter" &&
    panel.closest('[data-slot="tabs"]') === self
  ) {
    slideState.value = null;
  }
}

provide(TabsContext, {
  value,
  select: (next) => {
    value.value = next;
  },
  baseId: useId(),
  orientation: computed(() => props.orientation),
  activationMode: computed(() => props.activationMode),
  variants,
  tabs,
  direction,
  slide,
});

// Read in the render, so attribute changes re-render the root
const rootAttrs = () => {
  const { class: className, onAnimationend, ...rest } = attrs;
  return {
    ...rest,
    // Keeps a consumer's @animationend listener(s) alongside ours
    onAnimationend: (event: AnimationEvent) => {
      for (const listener of [onAnimationend].flat()) {
        if (typeof listener === "function") listener(event);
      }
      settle(event);
    },
    "data-slot": "tabs",
    "data-direction": direction.value,
    "data-sliding": slide.value ? "" : undefined,
    ...variantData(variants.value),
    class: slotClass(slots, "root", variants.value, normalizeClass(className)),
  };
};
</script>

<template>
  <div ref="root" v-bind="rootAttrs()"><slot /></div>
</template>
