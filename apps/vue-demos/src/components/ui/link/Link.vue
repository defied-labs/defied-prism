<script setup lang="ts">
import { Comment, h, normalizeClass, useAttrs, type VNode, type VNodeArrayChildren } from "vue";
import { Slot } from "@defied/prism-vue";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import styles from "./Link.module.css";

export interface LinkProps {
  tone?: "primary" | "neutral" | "muted";
  underline?: "always" | "hover" | "none";
  /** Open in a new tab (rel="noopener noreferrer") and announce it. */
  external?: boolean;
  /** Text announced for external links. */
  externalLabel?: string;
  /** Merge onto the single child, e.g. a router `<RouterLink>`. */
  asChild?: boolean;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = { "root": { base: styles["root"], variants: {} } };

defineOptions({ inheritAttrs: false });

const props = withDefaults(defineProps<LinkProps>(), {
  tone: "primary",
  underline: "always",
  external: false,
  externalLabel: "(opens in a new tab)",
  asChild: false,
});

const attrs = useAttrs();

type SlotFn = (...args: unknown[]) => VNodeArrayChildren;
// The slotted node's type is only known at runtime: skip h()'s per-type overloads
const hDynamic = h as (type: unknown, props?: Record<string, unknown>, slots?: Record<string, SlotFn>) => VNode;

/**
 * The first slotted node with `after` appended to its own content: an
 * element's children, or a component's (e.g. RouterLink) default slot.
 */
function withTrailing(nodes: VNode[] | undefined, after: VNodeArrayChildren): VNode | undefined {
  const child = nodes?.find((node) => node.type !== Comment);
  if (!child || after.length === 0) return child;
  const own = child.children;
  const next =
    typeof child.type === "string"
      ? h(child.type, child.props ?? undefined, [...((Array.isArray(own) ? own : own == null ? [] : [own]) as VNodeArrayChildren), ...after])
      : hDynamic(child.type, child.props ?? undefined, {
          ...Object.fromEntries(Object.entries((own ?? {}) as Record<string, SlotFn>).filter(([k]) => k !== "_")),
          default: (...args: unknown[]) => [...((own as { default?: SlotFn } | null)?.default?.(...args) ?? []), ...after],
        });
  // Keep the consumer's template ref and key on the rebuilt node
  return Object.assign(next, { ref: child.ref, key: child.key });
}

const hint = () =>
  props.external ? [" ", h("span", { "data-part": "external-hint" }, props.externalLabel)] : [];

const variants = () => ({ tone: props.tone, underline: props.underline });

// Read in the render, so attribute changes re-render the link
const rootAttrs = () => {
  const { class: className, ...rest } = attrs;
  const rel = rest.rel as string | undefined;
  return {
    ...rest,
    ...(props.external
      ? {
          target: (rest.target as string | undefined) ?? "_blank",
          rel: [...new Set([...(rel?.split(/\s+/) ?? []), "noopener", "noreferrer"])]
            .filter(Boolean)
            .join(" "),
        }
      : {}),
    "data-slot": "link",
    ...variantData(variants()),
    class: slotClass(slots, "root", variants(), normalizeClass(className)),
  };
};
</script>

<template>
  <!-- The hint goes inside the child so it stays part of the link's name -->
  <Slot v-if="props.asChild" v-bind="rootAttrs()"><component :is="withTrailing($slots.default?.(), hint())" /></Slot>
  <a v-else v-bind="rootAttrs()"><slot /><template v-if="props.external">{{ " " }}<span data-part="external-hint">{{ props.externalLabel }}</span></template></a>
</template>
