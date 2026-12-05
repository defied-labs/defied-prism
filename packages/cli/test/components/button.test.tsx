// @vitest-environment jsdom
import { rmSync } from "node:fs";
import path from "node:path";
import { createElement as h, createRef } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";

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

  it("loading: spinner inside the child, busy and blocked", () => {
    render(h(m.Button, { asChild: true, loading: true }, h("a", { href: "/docs" }, "Docs")));
    expect(link().getAttribute("aria-busy")).toBe("true");
    expect(link().getAttribute("aria-disabled")).toBe("true");
    expect(link().firstElementChild?.getAttribute("data-part")).toBe("spinner");
    expect(link().textContent).toBe("Docs");
  });
});
