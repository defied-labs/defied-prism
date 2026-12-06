import * as React from "react";
import {
  cloneElement,
  forwardRef,
  isValidElement,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";

import { useComposedRefs } from "./hooks";

type AnyProps = Record<string, any>;

const REACT_LAZY_TYPE = Symbol.for("react.lazy");

interface LazyNode {
  $$typeof: symbol;
  _payload: unknown;
  _init: (payload: unknown) => ReactNode;
}

function isLazyNode(node: unknown): node is LazyNode {
  return (
    typeof node === "object" &&
    node !== null &&
    (node as { $$typeof?: unknown }).$$typeof === REACT_LAZY_TYPE &&
    typeof (node as { _init?: unknown })._init === "function"
  );
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

// React 19's `use`, read dynamically so React 18 builds don't fail to import it
const use = (React as unknown as { use?: <T>(usable: PromiseLike<T>) => T }).use;

/**
 * Unwraps a lazy child into the element it stands for. React Server Components
 * can pass a client component a lazy reference (`$$typeof: react.lazy`)
 * instead of an element, e.g. a Next.js `<Link>` written in a server
 * component; `Children.only` and `isValidElement` reject those. Suspends while
 * the reference is still loading, like React does when it renders one.
 * Call it during render, before inspecting `children`.
 */
export function resolveSlotChild(children: ReactNode): ReactNode {
  let node: unknown = children;
  // A resolved reference can itself be lazy; unwrap until it isn't
  while (isLazyNode(node)) {
    node = isThenable(node._payload) && use ? use(node._payload) : node._init(node._payload);
  }
  return node as ReactNode;
}

/**
 * Merges slot props onto the child's props: event handlers run the child's
 * first, then the slot's (unless the child prevented default); classNames
 * and styles combine; other child props win.
 */
export function mergeProps(slotProps: AnyProps, childProps: AnyProps): AnyProps {
  const merged: AnyProps = { ...slotProps, ...childProps };
  for (const key of Object.keys(slotProps)) {
    const slotValue = slotProps[key];
    const childValue = childProps[key];
    if (/^on[A-Z]/.test(key) && typeof slotValue === "function" && typeof childValue === "function") {
      merged[key] = (event: { defaultPrevented?: boolean }, ...rest: unknown[]) => {
        childValue(event, ...rest);
        if (!event?.defaultPrevented) slotValue(event, ...rest);
      };
    } else if (key === "className" && slotValue && childValue) {
      merged[key] = `${slotValue} ${childValue}`;
    } else if (key === "style" && slotValue && childValue) {
      merged[key] = { ...slotValue, ...childValue };
    }
  }
  return merged;
}

export interface SlotProps extends HTMLAttributes<HTMLElement> {
  children: ReactElement;
}

/** Renders its single child with the slot's props and ref merged in (the `asChild` pattern). */
export const Slot = forwardRef<HTMLElement, SlotProps>(({ children: rawChildren, ...props }, ref) => {
  const children = resolveSlotChild(rawChildren);
  const childProps = (isValidElement(children) ? children.props : {}) as AnyProps;
  // React 19 exposes ref as a prop; React 18 on the element
  const childRef: Ref<HTMLElement> | undefined =
    childProps.ref ?? (children as unknown as { ref?: Ref<HTMLElement> }).ref;
  const composedRef = useComposedRefs(ref, childRef);

  if (!isValidElement(children)) return null;
  return cloneElement(children, { ...mergeProps(props, childProps), ref: composedRef } as AnyProps);
});
Slot.displayName = "Slot";
