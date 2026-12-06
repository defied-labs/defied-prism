import { createRef, createElement as h } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Slot, mergeProps, resolveSlotChild } from "../src";

/** A settled lazy reference, the shape React Server Components pass to client components. */
const lazy = (value: unknown) => {
  const chunk = Object.assign(Promise.resolve(value), { status: "fulfilled", value });
  return { $$typeof: Symbol.for("react.lazy"), _payload: chunk, _init: () => value } as any;
};

describe("mergeProps", () => {
  it("chains handlers child-first and respects preventDefault", () => {
    const calls: string[] = [];
    const merged = mergeProps(
      { onClick: () => calls.push("slot") },
      { onClick: () => calls.push("child") },
    );
    merged.onClick({ defaultPrevented: false });
    expect(calls).toEqual(["child", "slot"]);

    const slot = vi.fn();
    mergeProps({ onClick: slot }, { onClick: () => {} }).onClick({ defaultPrevented: true });
    expect(slot).not.toHaveBeenCalled();
  });

  it("combines className and style; child wins elsewhere", () => {
    expect(
      mergeProps(
        { className: "a", style: { color: "red" }, id: "slot", "aria-describedby": "d" },
        { className: "b", style: { margin: 0 }, id: "child" },
      ),
    ).toEqual({
      className: "a b",
      style: { color: "red", margin: 0 },
      id: "child",
      "aria-describedby": "d",
    });
  });
});

describe("Slot", () => {
  it("renders the child with merged props and both refs", () => {
    const slotRef = createRef<HTMLElement>();
    const childRef = createRef<HTMLButtonElement>();
    const onFocus = vi.fn();
    render(
      h(Slot, { ref: slotRef, onFocus, "data-x": "1" } as any, h("button", { ref: childRef }, "Go")),
    );
    const button = screen.getByRole("button", { name: "Go" });
    expect(button.getAttribute("data-x")).toBe("1");
    expect(slotRef.current).toBe(button);
    expect(childRef.current).toBe(button);
    button.focus();
    expect(onFocus).toHaveBeenCalled();
  });

  it("renders a lazy child (server component reference) instead of dropping it", () => {
    render(h(Slot, { "data-x": "1" } as any, lazy(h("a", { href: "/x" }, "Docs"))));
    expect(screen.getByRole("link", { name: "Docs" }).getAttribute("data-x")).toBe("1");
  });
});

describe("resolveSlotChild", () => {
  it("returns non-lazy children unchanged", () => {
    const el = h("a", { href: "/x" });
    expect(resolveSlotChild(el)).toBe(el);
    expect(resolveSlotChild("text")).toBe("text");
    expect(resolveSlotChild(null)).toBeNull();
  });

  it("unwraps nested lazy references, and ones whose payload isn't a thenable", () => {
    const el = h("a", { href: "/x" });
    function Probe() {
      const inner = { $$typeof: Symbol.for("react.lazy"), _payload: el, _init: (p: unknown) => p };
      return resolveSlotChild(lazy(inner)) === el ? "ok" : "wrong";
    }
    render(h(Probe));
    expect(screen.getByText("ok")).toBeTruthy();
  });
});
