import { onBeforeUnmount, onMounted, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue";
import { anchorPopup, type AnchorOptions } from "@defied/prism-core";

export interface UseAnchorOptions extends AnchorOptions {
  /** `data-slot` of the element around the popup that it is positioned against. */
  root: string;
}

/**
 * Keeps a popup next to its component's root while `present`: in the
 * viewport, and not clipped by scrolling ancestors. The recipe's own
 * position is what shows until then (server-rendered, open by default).
 */
export function useAnchor(
  present: MaybeRefOrGetter<boolean>,
  el: Ref<HTMLElement | null | undefined>,
  options: MaybeRefOrGetter<UseAnchorOptions>,
): void {
  let stop: (() => void) | undefined;
  const update = () => {
    stop?.();
    stop = undefined;
    const { root, side, align } = toValue(options);
    const popup = el.value;
    const anchor = popup?.closest(`[data-slot="${root}"]`);
    if (toValue(present) && popup && anchor) stop = anchorPopup(anchor, popup, { side, align });
  };
  onMounted(update);
  watch(
    () => {
      const { root, side, align } = toValue(options);
      return [toValue(present), root, side, align];
    },
    update,
    { flush: "post" },
  );
  onBeforeUnmount(() => stop?.());
}
