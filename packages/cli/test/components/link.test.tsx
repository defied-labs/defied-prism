// @vitest-environment jsdom
import { rmSync } from "node:fs";
import path from "node:path";
import {
  createElement as h,
  createRef,
  forwardRef,
  type AnchorHTMLAttributes,
  type MouseEvent,
  Suspense,
} from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";
import { lazyElement } from "../support/lazy";

const NAMESPACE = "link";
let m: Record<string, any>;

beforeAll(async () => {
  m = await loadGenerated("link", "tailwind", NAMESPACE);
});
afterEach(cleanup);
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

describe("Link", () => {
  it("is a plain link by default", () => {
    render(h(m.Link, { href: "/docs" }, "Docs"));
    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.getAttribute("target")).toBeNull();
    expect(link.getAttribute("rel")).toBeNull();
    expect(link.querySelector('[data-part="external-hint"]')).toBeNull();
  });

  it("external: new tab, safe rel (keeping the user's), announced", () => {
    render(h(m.Link, { href: "https://example.com", external: true, rel: "me" }, "Example"));
    const link = screen.getByRole("link", { name: "Example (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")!.split(" ").sort()).toEqual(["me", "noopener", "noreferrer"]);
  });

  it("asChild merges onto the child element and composes handlers", async () => {
    const user = userEvent.setup();
    const calls: string[] = [];
    render(
      h(
        m.Link,
        { asChild: true, tone: "muted", onClick: () => calls.push("link") },
        h(
          "a",
          {
            href: "/router",
            onClick: (e: MouseEvent) => {
              e.preventDefault();
              calls.push("child");
            },
          },
          "Router",
        ),
      ),
    );
    const link = screen.getByRole("link", { name: "Router" });
    expect(link.getAttribute("data-slot")).toBe("link");
    expect(link.getAttribute("data-tone")).toBe("muted");
    await user.click(link);
    // Child handler first; it prevented default so the Link's is skipped
    expect(calls).toEqual(["child"]);
  });

  it("is keyboard focusable", async () => {
    const user = userEvent.setup();
    render(h(m.Link, { href: "/docs" }, "Docs"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link"));
  });
});

describe("Link asChild + external", () => {
  it("keeps the new-tab announcement inside an element child", () => {
    render(h(m.Link, { asChild: true, external: true }, h("a", { href: "https://example.com" }, "Example")));
    const link = screen.getByRole("link", { name: "Example (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.querySelector('[data-part="external-hint"]')).not.toBeNull();
  });

  it("keeps it inside a component child (router link) and forwards the ref", () => {
    const RouterLink = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement>>(
      (props, ref) => h("a", { ...props, ref, "data-router": "" }),
    );
    const ref = createRef<HTMLAnchorElement>();
    render(h(m.Link, { asChild: true, external: true, ref }, h(RouterLink, { href: "/x" }, "Docs")));
    const link = screen.getByRole("link", { name: "Docs (opens in a new tab)" });
    expect(link.hasAttribute("data-router")).toBe(true);
    expect(ref.current).toBe(link);
  });

  it("accepts a lazy child from a server component (resolved)", () => {
    const { node } = lazyElement(h("a", { href: "/x" }, "Docs"));
    render(h(m.Link, { asChild: true, external: true }, node));
    const link = screen.getByRole("link", { name: "Docs (opens in a new tab)" });
    expect(link.getAttribute("data-slot")).toBe("link");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("accepts a lazy child from a server component (still loading: suspends)", async () => {
    const { node, resolve } = lazyElement(h("a", { href: "/x" }, "Docs"), true);
    // Rendered inside an async act so React can retry once the chunk resolves
    await act(async () => {
      render(h(Suspense, { fallback: h("p", {}, "loading") }, h(m.Link, { asChild: true }, node)));
    });
    expect(screen.getByText("loading")).toBeTruthy();
    resolve();
    await act(async () => {});
    expect((await screen.findByRole("link", { name: "Docs" })).getAttribute("data-slot")).toBe("link");
  });

  it("adds nothing when not external", () => {
    render(h(m.Link, { asChild: true }, h("a", { href: "/x" }, "Docs")));
    expect(screen.getByRole("link").textContent).toBe("Docs");
  });
});
