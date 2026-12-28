import { getCurrentInstance, onMounted, readonly, ref, type Ref } from "vue";

/**
 * False on the server and while hydrating its markup, true from then on
 * (and from the first render when there is nothing to hydrate). For what
 * the server can't know: today's date.
 */
export function useHydrated(): Readonly<Ref<boolean>> {
  // While hydrating, a component's vnode already has the server's element
  const hydrating = getCurrentInstance()?.vnode.el != null;
  const hydrated = ref(typeof document !== "undefined" && !hydrating);
  onMounted(() => {
    hydrated.value = true;
  });
  return readonly(hydrated);
}
