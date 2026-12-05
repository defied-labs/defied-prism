import { computed, onBeforeUnmount, ref, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref } from "vue";
import { measureCollapse, onExitComplete } from "@defied/prism-core";

/**
 * Keeps an overlay mounted while its exit animation plays. Render the element
 * with `v-if="present"` and `data-state="state"`; when `open` turns false the
 * element stays with `data-state="closed"` until the animation its recipe
 * sets for `_closed` ends (immediately when nothing animates).
 */
export function usePresence(
  open: MaybeRefOrGetter<boolean>,
  el: Ref<HTMLElement | null | undefined>,
): { present: ComputedRef<boolean>; state: ComputedRef<"open" | "closed"> } {
  const lingering = ref(toValue(open));
  let cancel = () => {};

  watch(
    () => toValue(open),
    (isOpen) => {
      cancel();
      if (isOpen) lingering.value = true;
    },
    { flush: "sync" },
  );
  // After the DOM shows data-state="closed", so the exit animation is running
  watch(
    () => [toValue(open), lingering.value] as const,
    ([isOpen, isLingering]) => {
      if (isOpen || !isLingering) return;
      const node = el.value;
      if (!node) {
        lingering.value = false;
        return;
      }
      cancel = onExitComplete(node, () => {
        lingering.value = false;
      });
    },
    { flush: "post" },
  );
  onBeforeUnmount(() => cancel());

  return {
    present: computed(() => toValue(open) || lingering.value),
    state: computed(() => (toValue(open) ? "open" : "closed")),
  };
}

/**
 * Presence for a disclosure that grows open and shrinks shut (`prism-expand`
 * / `prism-collapse` under `_open` / `_closed`). Render the element with
 * `v-if="present"` and `data-state="state"`. `state` stays undefined until
 * `open` first changes, so content that starts open (or is server-rendered
 * open) doesn't animate in on load.
 */
export function useCollapse(
  open: MaybeRefOrGetter<boolean>,
  el: Ref<HTMLElement | null | undefined>,
): { present: ComputedRef<boolean>; state: ComputedRef<"open" | "closed" | undefined> } {
  const changed = ref(false);
  watch(
    () => toValue(open),
    () => {
      changed.value = true;
    },
    { flush: "sync" },
  );
  // Registered before usePresence's watcher, so the height is set before its exit wait starts.
  // Also fires on the first change, even when open flips and back within one tick.
  watch(
    () => [toValue(open), changed.value] as const,
    () => {
      if (el.value) measureCollapse(el.value);
    },
    { flush: "post" },
  );
  const { present, state } = usePresence(open, el);
  return { present, state: computed(() => (changed.value ? state.value : undefined)) };
}
