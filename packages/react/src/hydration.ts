import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False on the server and while hydrating its markup, true from then on
 * (and from the first render when there is nothing to hydrate). For what
 * the server can't know or render: today's date, content portaled to
 * `<body>`.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
