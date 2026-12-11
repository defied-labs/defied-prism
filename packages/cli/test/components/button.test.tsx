// @vitest-environment jsdom
import { rmSync } from "node:fs";
import path from "node:path";
import { createElement as h, createRef, Fragment, Suspense, useLayoutEffect } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";
import { lazyElement } from "../support/lazy";

const NAMESPACE = "button";
let m: Record<string, any>;

beforeAll(async () => {
  m = await loadGenerated("button", "tailwind", NAMESPACE);
});
afterEach(cleanup);
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

const button = () => screen.getByRole("button");

describe("Button composition attributes", () => {
  it("owns data-slot and data-state by default", () => {
    render(h(m.Button, null, "Save"));
    expect(button().getAttribute("data-slot")).toBe("button");
    expect(button().getAttribute("data-state")).toBe("idle");
  });

  it("reflects disabled and loading in data-state", () => {
    const { rerender } = render(h(m.Button, { disabled: true }, "Save"));
    expect(button().getAttribute("data-state")).toBe("disabled");
    rerender(h(m.Button, { loading: true }, "Save"));
    expect(button().getAttribute("data-state")).toBe("loading");
  });

  it.each([
    ["loading", { loading: true }],
    ["disabled", { disabled: true }],
  ])("never commits a stale data-state when %s turns off", (_name, on) => {
    // What a sibling's layout effect reads, before the browser paints
    const seen: (string | null)[] = [];
    function Spy() {
      useLayoutEffect(() => void seen.push(button().getAttribute("data-state")));
      return null;
    }
    const ui = (props: Record<string, unknown>) => h(Fragment, null, h(m.Button, props, "Save"), h(Spy));
    const { rerender } = render(ui(on));
    seen.length = 0;
    rerender(ui({}));
    expect(seen[0]).toBe("idle");
  });

  it("lets a composing component name the slot and own data-state", () => {
    const { rerender } = render(
      h(m.Button, { "data-slot": "dialog-trigger", "data-state": "closed" }, "Open"),
    );
    expect(button().getAttribute("data-slot")).toBe("dialog-trigger");
    expect(button().getAttribute("data-state")).toBe("closed");
    rerender(h(m.Button, { "data-slot": "dialog-trigger", "data-state": "open", loading: true }, "Open"));
    expect(button().getAttribute("data-state")).toBe("open");
  });
});

describe("Button asChild", () => {
  const link = () => screen.getByRole("link");

  it("renders the child with button styling and no button-only attributes", () => {
    const ref = createRef<HTMLAnchorElement>();
    render(h(m.Button, { asChild: true, variant: "outline", ref }, h("a", { href: "/docs" }, "Docs")));
    expect(screen.queryByRole("button")).toBeNull();
    expect(link().getAttribute("href")).toBe("/docs");
    expect(link().getAttribute("data-slot")).toBe("button");
    expect(link().getAttribute("data-variant")).toBe("outline");
    expect(link().className).not.toBe("");
    expect(link().hasAttribute("type")).toBe(false);
    expect(link().hasAttribute("disabled")).toBe(false);
    expect(ref.current).toBe(link());
  });

  it("disabled: aria-disabled and activation is blocked", () => {
    let clicked = false;
    render(
      h(m.Button, { asChild: true, disabled: true, onClick: () => (clicked = true) }, h("a", { href: "/docs" }, "Docs")),
    );
    expect(link().getAttribute("aria-disabled")).toBe("true");
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    link().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(clicked).toBe(false);
  });

  it("accepts a lazy child from a server component (resolved)", () => {
    const { node } = lazyElement(h("a", { href: "/docs" }, "Docs"));
    render(h(m.Button, { asChild: true, loading: true }, node));
    expect(link().getAttribute("href")).toBe("/docs");
    expect(link().getAttribute("data-slot")).toBe("button");
    expect(link().firstElementChild?.getAttribute("data-part")).toBe("spinner");
  });

  it("accepts a lazy child from a server component (still loading: suspends)", async () => {
    const { node, resolve } = lazyElement(h("a", { href: "/docs" }, "Docs"), true);
    // Rendered inside an async act so React can retry once the chunk resolves
    await act(async () => {
      render(h(Suspense, { fallback: h("p", {}, "loading") }, h(m.Button, { asChild: true }, node)));
    });
    expect(screen.getByText("loading")).toBeTruthy();
    resolve();
    await act(async () => {});
    expect((await screen.findByRole("link")).getAttribute("data-slot")).toBe("button");
  });

  it("loading: spinner inside the child, busy and blocked", () => {
    render(h(m.Button, { asChild: true, loading: true }, h("a", { href: "/docs" }, "Docs")));
    expect(link().getAttribute("aria-busy")).toBe("true");
    expect(link().getAttribute("aria-disabled")).toBe("true");
    expect(link().firstElementChild?.getAttribute("data-part")).toBe("spinner");
    expect(link().textContent).toBe("Docs");
  });
});
