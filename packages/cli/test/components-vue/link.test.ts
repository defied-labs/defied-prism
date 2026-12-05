// @vitest-environment jsdom
/** Link behavior for the Vue target; mirrors test/components/link.test.tsx. */
import { rmSync } from "node:fs";
import path from "node:path";
import { defineComponent, h, nextTick, ref } from "vue";
import { cleanup, render, screen } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";

const NAMESPACE = "link-vue";
let m: Record<string, any>;

beforeAll(async () => {
  m = await loadGenerated("link", "tailwind", NAMESPACE, "vue");
});
afterEach(cleanup);
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

const show = (node: () => unknown) => render({ render: node });

describe("Link (vue)", () => {
  it("is a plain link by default", () => {
    show(() => h(m.Link, { href: "/docs" }, () => "Docs"));
    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.getAttribute("target")).toBeNull();
    expect(link.getAttribute("rel")).toBeNull();
    expect(link.querySelector('[data-part="external-hint"]')).toBeNull();
  });

  it("external: new tab, safe rel (keeping the user's), announced", () => {
    show(() => h(m.Link, { href: "https://example.com", external: true, rel: "me" }, () => "Example"));
    const link = screen.getByRole("link", { name: "Example (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")!.split(" ").sort()).toEqual(["me", "noopener", "noreferrer"]);
  });

  it("asChild merges onto the child element and composes handlers", async () => {
    const user = userEvent.setup();
    const calls: string[] = [];
    show(() =>
      h(m.Link, { asChild: true, tone: "muted", onClick: () => calls.push("link") }, () =>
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
    show(() => h(m.Link, { href: "/docs" }, () => "Docs"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link"));
  });
});

describe("Link asChild + external (vue)", () => {
  it("keeps the new-tab announcement inside an element child", () => {
    show(() => h(m.Link, { asChild: true, external: true }, () => h("a", { href: "https://example.com" }, "Example")));
    const link = screen.getByRole("link", { name: "Example (opens in a new tab)" });
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.querySelector('[data-part="external-hint"]')).not.toBeNull();
  });

  it("keeps it inside a component child (RouterLink) and keeps the template ref", async () => {
    const RouterLink = defineComponent({
      setup: (_, { slots }) => () => h("a", { "data-router": "" }, slots.default?.()),
    });
    const el = ref<{ $el: HTMLElement } | null>(null);
    show(() =>
      h(m.Link, { asChild: true, external: true }, () => h(RouterLink, { href: "/x", ref: el }, () => "Docs")),
    );
    await nextTick();
    const link = screen.getByRole("link", { name: "Docs (opens in a new tab)" });
    expect(link.hasAttribute("data-router")).toBe(true);
    expect(link.getAttribute("href")).toBe("/x");
    expect(el.value?.$el).toBe(link);
  });

  it("adds nothing when not external", () => {
    show(() => h(m.Link, { asChild: true }, () => h("a", { href: "/x" }, "Docs")));
    expect(screen.getByRole("link").textContent).toBe("Docs");
  });
});
