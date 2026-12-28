<script setup lang="ts">
import { Comment, h, normalizeClass, useAttrs, watch, type VNode, type VNodeArrayChildren } from "vue";
import { Slot, useMachine } from "@defied/prism-vue";
import {
  buttonMachineDefinition,
  ButtonEvents,
} from "@defied/prism-core/components/button";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import styles from "./Button.module.css";

export interface ButtonProps {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "destructive" | "link";
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  fullWidth?: boolean;
  /** Shows a spinner and ignores activation while staying focusable. */
  loading?: boolean;
  disabled?: boolean;
  type?: "button" | "submit" | "reset";
  /**
   * Merge onto the single child instead of rendering a `<button>`, e.g. a
   * link that looks like a button: `<Button as-child><a href="/docs">Docs</a></Button>`.
   * `disabled` and `loading` become `aria-disabled` and block activation.
   */
  asChild?: boolean;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = { "root": { base: styles["root"], variants: {} } };

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<ButtonProps>(), {
  variant: "primary",
  size: "md",
  fullWidth: false,
  loading: false,
  disabled: false,
  type: "button",
  asChild: false,
});

const emit = defineEmits<{ click: [event: MouseEvent] }>();

const attrs = useAttrs();
const { status, send } = useMachine(buttonMachineDefinition);

// Props own disabled/loading; mirror them into the machine.
// Events that don't apply to the current state are ignored.
watch(
  () => [props.disabled, props.loading] as const,
  ([disabled, loading]) => {
    send(disabled ? ButtonEvents.disable() : ButtonEvents.enable());
    send(loading ? ButtonEvents.startLoading() : ButtonEvents.stopLoading());
  },
  { immediate: true },
);

// Space doesn't activate links: only Enter shows the pressed state
const isPressKey = (key: string) => key === "Enter" || (!props.asChild && key === " ");

type SlotFn = (...args: unknown[]) => VNodeArrayChildren;
// The slotted node's type is only known at runtime: skip h()'s per-type overloads
const hDynamic = h as (type: unknown, props?: Record<string, unknown>, slots?: Record<string, SlotFn>) => VNode;

/**
 * The first slotted node with `before` prepended to its own content: an
 * element's children, or a component's (e.g. RouterLink) default slot.
 */
function withLeading(nodes: VNode[] | undefined, before: VNodeArrayChildren): VNode | undefined {
  const child = nodes?.find((node) => node.type !== Comment);
  if (!child || before.length === 0) return child;
  const own = child.children;
  const next =
    typeof child.type === "string"
      ? h(child.type, child.props ?? undefined, [...before, ...((Array.isArray(own) ? own : own == null ? [] : [own]) as VNodeArrayChildren)])
      : hDynamic(child.type, child.props ?? undefined, {
          ...Object.fromEntries(Object.entries((own ?? {}) as Record<string, SlotFn>).filter(([k]) => k !== "_")),
          default: (...args: unknown[]) => [...before, ...((own as { default?: SlotFn } | null)?.default?.(...args) ?? [])],
        });
  // Keep the consumer's template ref and key on the rebuilt node
  return Object.assign(next, { ref: child.ref, key: child.key });
}

const spinner = () => (props.loading ? [h("span", { "data-part": "spinner", "aria-hidden": "true" })] : []);
const inert = () => props.disabled || props.loading;
const variants = () => ({ variant: props.variant, size: props.size, fullWidth: props.fullWidth });

// Read in the render, so attribute changes re-render the button
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  return {
    ...rest,
    ...variantData(variants()),
    // A component composing this one (e.g. a dialog trigger) may name the
    // slot and own the state attribute
    "data-slot": (attrs["data-slot"] as string | undefined) ?? "button",
    "data-state":
      (attrs["data-state"] as string | undefined) ??
      (props.disabled ? "disabled" : props.loading ? "loading" : status.value),
    class: slotClass(slots, "root", variants(), normalizeClass(className)),
  };
};

function onClick(event: MouseEvent) {
  if (inert()) {
    event.preventDefault();
    return;
  }
  emit("click", event);
}

function onPointerDown(event: PointerEvent) {
  // Not captured: a captured pointer clicks the button even when released
  // somewhere else. Leaving cancels the press instead (@pointerleave)
  if (!inert() && event.button === 0) send(ButtonEvents.press());
}

function onKeyDown(event: KeyboardEvent) {
  if (!inert() && !event.repeat && isPressKey(event.key)) send(ButtonEvents.press());
}

function onKeyUp(event: KeyboardEvent) {
  if (isPressKey(event.key)) send(ButtonEvents.release());
}
</script>

<template>
  <!-- Links don't support type/disabled: aria-disabled blocks activation instead -->
  <Slot
    v-if="asChild"
    v-bind="rootAttrs()"
    :aria-disabled="inert() || undefined"
    :aria-busy="loading || undefined"
    @click="onClick"
    @pointerdown="onPointerDown"
    @pointerup="send(ButtonEvents.release())"
    @pointerleave="send(ButtonEvents.release())"
    @pointercancel="send(ButtonEvents.release())"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @focus="send(ButtonEvents.focus())"
    @blur="send(ButtonEvents.blur())"
  ><component :is="withLeading($slots.default?.(), spinner())" /></Slot>
  <button
    v-else
    v-bind="rootAttrs()"
    :type="type"
    :disabled="disabled"
    :aria-disabled="loading || undefined"
    :aria-busy="loading || undefined"
    @click="onClick"
    @pointerdown="onPointerDown"
    @pointerup="send(ButtonEvents.release())"
    @pointerleave="send(ButtonEvents.release())"
    @pointercancel="send(ButtonEvents.release())"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @focus="send(ButtonEvents.focus())"
    @blur="send(ButtonEvents.blur())"
  >
    <span v-if="loading" data-part="spinner" aria-hidden="true" />
    <slot />
  </button>
</template>
