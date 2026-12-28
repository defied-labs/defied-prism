<script setup lang="ts">
import { normalizeClass, onBeforeUnmount, onMounted, ref, useAttrs, watch } from "vue";
import { hideOthers, lockScroll, onDismiss, slotClass, trapFocus, variantData } from "@defied/prism-core";
import { useHydrated, usePresence } from "@defied/prism-vue";
import { slots } from "./styles";
import { useDrawer } from "./context";

export interface DrawerContentProps {
  /** Edge of the viewport the drawer slides from. */
  side?: "left" | "right" | "top" | "bottom";
  /** Width (left/right) or height (top/bottom). */
  size?: "sm" | "md" | "lg" | "full";
  /** Close when clicking outside (default true). */
  closeOnOutsideClick?: boolean;
  /** Close on Escape (default true). */
  closeOnEscape?: boolean;
  /** Element to focus on open; defaults to the first focusable element. */
  initialFocus?: () => HTMLElement | null;
}

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<DrawerContentProps>(), {
  side: "right",
  size: "md",
  closeOnOutsideClick: true,
  closeOnEscape: true,
  initialFocus: undefined,
});

const attrs = useAttrs();
const drawer = useDrawer("DrawerContent");
const contentRef = ref<HTMLDivElement | null>(null);
const portalRef = ref<HTMLDivElement | null>(null);
// Content teleported to <body> can't be hydrated: it renders right after
const hydrated = useHydrated();
// Stays mounted, data-state="closed", while the exit animation plays
const { present, state } = usePresence(() => drawer.open.value, contentRef);

// Focus returns to the trigger, else to what had focus (controlled opens).
// Captured at once, before an autofocus field inside can have taken focus.
let opener: HTMLElement | null = null;
function captureOpener(isOpen: boolean) {
  if (!isOpen || contentRef.value || typeof document === "undefined") return;
  opener = drawer.trigger.current ?? (document.activeElement as HTMLElement | null);
  drawer.trigger.current = null;
}
watch(() => drawer.open.value, captureOpener, { flush: "sync", immediate: true });

const variants = () => ({ side: props.side, size: props.size });

let cleanups: Array<() => void> = [];
function teardown() {
  for (const cleanup of cleanups.reverse()) cleanup();
  cleanups = [];
}

function activate(open: boolean) {
  teardown();
  const content = contentRef.value;
  const portal = portalRef.value;
  if (!open || !content || !portal) return;
  cleanups = [
    lockScroll(),
    hideOthers(portal),
    onDismiss({
      inside: () => [content],
      // Asked when a dismissal happens: activating again for a changed prop
      // would move focus back to the start while the user is typing
      escape: () => props.closeOnEscape,
      outside: () => props.closeOnOutsideClick,
      onDismiss: () => {
        drawer.open.value = false;
      },
    }),
    // Last, so focus moves in after the rest of the page is inert
    trapFocus(content, { initialFocus: props.initialFocus?.(), opener }),
  ];
}

// After the DOM updates, like a React effect (an immediate watcher would run before mount)
const active = () => drawer.open.value && hydrated.value;
onMounted(() => activate(active()));
watch(active, activate, { flush: "post" });
onBeforeUnmount(teardown);

// Read in the render, so attribute and state changes re-render the content
const contentAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    id: drawer.contentId,
    role: "dialog",
    "aria-modal": drawer.open.value ? ("true" as const) : undefined,
    "aria-labelledby": drawer.hasTitle.value && !attrs["aria-label"] ? drawer.titleId : undefined,
    "aria-describedby": drawer.hasDescription.value ? drawer.descriptionId : undefined,
    tabindex: -1,
    "data-state": state.value,
    "data-slot": "drawer-content",
    ...variantData(variants()),
    class: slotClass(slots, "content", variants(), normalizeClass(className)),
  };
};

const overlayAttrs = () => ({
  "aria-hidden": "true" as const,
  "data-state": state.value,
  "data-slot": "drawer-overlay",
  ...variantData(variants()),
  class: slotClass(slots, "overlay", variants()),
});
</script>

<template>
  <Teleport v-if="hydrated" to="body">
    <div v-if="present" ref="portalRef">
      <div v-bind="overlayAttrs()" />
      <div ref="contentRef" v-bind="contentAttrs()"><slot /></div>
    </div>
  </Teleport>
</template>
