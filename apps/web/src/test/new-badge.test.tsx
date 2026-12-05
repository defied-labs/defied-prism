import { render, screen } from "@testing-library/react";
import type { Item } from "fumadocs-core/page-tree";
import { describe, expect, it, vi } from "vitest";

import { newComponentBadges } from "@/lib/new-badge";

const page = (url: string, name: string): Item => ({ type: "page", url, name });

function transform(newComponents: string[], node: Item): Item {
  return newComponentBadges(newComponents).file(node);
}

describe("newComponentBadges", () => {
  it("badges a component page listed as new", () => {
    const node = transform(["badge"], page("/docs/components/badge", "Badge"));
    render(<>{node.name}</>);
    expect(screen.getByText("New")).toHaveAttribute("data-slot", "badge");
    expect(screen.getByText("Badge")).toBeInTheDocument();
  });

  it("renders without a key warning inside fumadocs' [icon, name] sidebar array", () => {
    const node = transform(["badge"], page("/docs/components/badge", "Badge"));
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    // fumadocs SidebarItem renders `[icon, name]` as Link children.
    const children = [null, node.name];
    render(<a href={node.url}>{children}</a>);
    const keyWarnings = errors.mock.calls.filter((args) =>
      args.some((arg) => typeof arg === "string" && arg.includes('unique "key"')),
    );
    errors.mockRestore();
    expect(keyWarnings).toEqual([]);
  });

  it("leaves components that aren't new untouched", () => {
    const node = page("/docs/components/button", "Button");
    expect(transform(["badge"], node)).toBe(node);
  });

  it("only matches component pages, not other docs with the same slug", () => {
    const node = page("/docs/badge", "Badge");
    expect(transform(["badge"], node)).toBe(node);
  });
});
