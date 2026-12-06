import type { ReactElement, ReactNode } from "react";

type Thenable<T> = Promise<T> & { status?: string; value?: T };

/**
 * A lazy element shaped like the ones React Server Components hand to a client
 * component: `$$typeof` is `react.lazy` and `_payload` is a thenable chunk
 * (here, a promise tagged the way React tags settled thenables). Not a valid
 * element, so `Children.only` and `isValidElement` reject it.
 */
export function lazyElement(element: ReactElement, pending = false): { node: ReactNode; resolve: () => void } {
  let resolve!: () => void;
  const payload: Thenable<ReactElement> = pending
    ? new Promise((done) => (resolve = () => done(element)))
    : Object.assign(Promise.resolve(element), { status: "fulfilled", value: element });
  if (!pending) resolve = () => {};
  const node = {
    $$typeof: Symbol.for("react.lazy"),
    _payload: payload,
    _init: (chunk: Thenable<ReactElement>) => {
      if (chunk.status === "fulfilled") return chunk.value;
      throw chunk;
    },
  } as unknown as ReactNode;
  return { node, resolve };
}
