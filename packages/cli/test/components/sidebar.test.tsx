// @vitest-environment jsdom
import { rmSync } from "node:fs";
import path from "node:path";
import { createElement as h } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";
import { lazyElement } from "../support/lazy";

const NAMESPACE = "sidebar";
let m: Record<string, any>;

beforeAll(async () => {
  m = await loadGenerated("sidebar", "tailwind", NAMESPACE);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  document.body.style.overflow = "";
});
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

/** Makes every `(max-width: …)` query match, as on a phone. */
function stubNarrowViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** A viewport `width` pixels wide: `(max-width: N px)` matches when width <= N. */
function stubViewportWidth(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: width <= Number(/max-width: ([\d.]+)px/.exec(query)?.[1] ?? Number.NaN),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** A viewport the test can resize: returns a function that crosses the breakpoint. */
function stubResizableViewport(narrow: boolean) {
  const listeners = new Set<() => void>();
  const state = { narrow };
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return state.narrow && query.includes("max-width");
    },
    media: query,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  }));
  return (next: boolean) =>
    act(() => {
      state.narrow = next;
      for (const listener of listeners) listener();
    });
}

const icon = h("svg", { "data-testid": "icon" });

function shell(
  layoutProps: Record<string, unknown> = {},
  sidebarProps: Record<string, unknown> = {},
  extra: {
    submenu?: Record<string, unknown>;
    content?: Record<string, unknown>;
    link?: Record<string, unknown>;
    trigger?: Record<string, unknown>;
    headerTrigger?: boolean;
  } = {},
) {
  return h(
    m.SidebarLayout,
    layoutProps,
    h(
      m.Sidebar,
      sidebarProps,
      h(m.SidebarHeader, {}, h("button", {}, "Team")),
      h(
        m.SidebarContent,
        {},
        h(
          m.SidebarGroup,
          {},
          h(m.SidebarGroupLabel, {}, "Platform"),
          h(
            m.SidebarMenu,
            {},
            h(m.SidebarItem, {}, h(m.SidebarLink, { href: "#home", icon, badge: "3", active: true, ...extra.link }, "Dashboard")),
            h(
              m.SidebarSubmenu,
              extra.submenu ?? {},
              h(m.SidebarSubmenuTrigger, { icon }, "Projects"),
              h(m.SidebarSubmenuContent, extra.content ?? {}, h(m.SidebarItem, {}, h(m.SidebarLink, { href: "#alpha" }, "Alpha"))),
            ),
          ),
        ),
      ),
    ),
    h(
      m.SidebarInset,
      {},
      h(m.SidebarTrigger, extra.trigger ?? {}),
      extra.headerTrigger ? h(m.SidebarTrigger, { "aria-label": "Menu" }) : null,
      h("main", {}, h("button", {}, "Outside")),
    ),
  );
}

const sidebar = () => document.querySelector<HTMLElement>('[data-slot="sidebar"]')!;
const layoutEl = () => document.querySelector<HTMLElement>('[data-slot="sidebar-layout"]')!;
const trigger = () => screen.getByRole("button", { name: "Toggle sidebar", hidden: true });
const projects = () => screen.getByRole("button", { name: /Projects/, hidden: true });
const link = (name: string) => screen.queryByRole("link", { name: new RegExp(name), hidden: true });

describe("Sidebar", () => {
  it("is a labelled navigation with a labelled group and the current page marked", () => {
    render(shell());
    expect(screen.getByRole("navigation", { name: "Sidebar" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Platform" })).toBeTruthy();
    const home = link("Dashboard")!;
    expect(home.getAttribute("aria-current")).toBe("page");
    expect(home.querySelector('[data-part="icon"]')!.getAttribute("aria-hidden")).toBe("true");
    expect(home.querySelector('[data-part="label"]')!.textContent).toBe("Dashboard");
    expect(home.querySelector('[data-part="badge"]')!.textContent).toBe("3");
  });

  it("collapses and expands from the trigger (uncontrolled)", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    render(shell({ onCollapsedChange }));
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(trigger().getAttribute("aria-controls")).toBe(sidebar().id);

    await user.click(trigger());
    expect(sidebar().getAttribute("data-state")).toBe("collapsed");
    expect(layoutEl().getAttribute("data-state")).toBe("collapsed");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(onCollapsedChange).toHaveBeenLastCalledWith(true);

    await user.click(trigger());
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
    expect(onCollapsedChange).toHaveBeenLastCalledWith(false);
  });

  it("follows a controlled collapsed prop", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    const { rerender } = render(shell({ collapsed: true, onCollapsedChange }));
    expect(sidebar().getAttribute("data-state")).toBe("collapsed");
    await user.click(trigger());
    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(sidebar().getAttribute("data-state")).toBe("collapsed");
    rerender(shell({ collapsed: false, onCollapsedChange }));
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
  });

  it("in the rail, keeps labels as accessible names and names each entry with a tooltip", () => {
    render(shell({ defaultCollapsed: true }, {}, { submenu: { defaultOpen: true } }));
    const home = link("Dashboard")!;
    expect(home.querySelector('[data-part="label"]')!.textContent).toBe("Dashboard");
    const tooltip = document.getElementById(home.getAttribute("aria-describedby")!)!;
    expect(tooltip.getAttribute("role")).toBe("tooltip");
    expect(tooltip.textContent).toBe("Dashboard");
    // Away from the page edge
    expect(tooltip.getAttribute("data-side")).toBe("right");
    // Submenus show closed in the rail
    expect(projects().getAttribute("aria-expanded")).toBe("false");
    expect(link("Alpha")).toBeNull();
  });

  it("in the rail, a submenu trigger expands the sidebar and opens its submenu", async () => {
    const user = userEvent.setup();
    render(shell({ defaultCollapsed: true }));
    await user.click(projects());
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
    expect(projects().getAttribute("aria-expanded")).toBe("true");
    expect(link("Alpha")).not.toBeNull();
    // Expanded, links lose their tooltip
    expect(link("Dashboard")!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("puts tooltips on the left of a right-hand rail", () => {
    render(shell({ defaultCollapsed: true }, { side: "right" }));
    const home = link("Dashboard")!;
    expect(document.getElementById(home.getAttribute("aria-describedby")!)!.getAttribute("data-side")).toBe("left");
  });

  it("off canvas, makes the collapsed sidebar inert", async () => {
    const user = userEvent.setup();
    render(shell({}, { collapsible: "offcanvas" }));
    expect(sidebar().hasAttribute("inert")).toBe(false);
    await user.click(trigger());
    expect(sidebar().getAttribute("data-state")).toBe("collapsed");
    expect(sidebar().hasAttribute("inert")).toBe(true);
    // No rail tooltips off canvas
    expect(link("Dashboard")!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("never collapses with collapsible=none, and leaves the trigger out", () => {
    render(shell({ defaultCollapsed: true }, { collapsible: "none" }));
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
    expect(document.querySelector('[data-slot="sidebar-trigger"]')).toBeNull();
  });

  it("in the rail, keeps focus on a submenu trigger that expands the sidebar", async () => {
    const user = userEvent.setup();
    render(shell({ defaultCollapsed: true }));
    projects().focus();
    await user.keyboard("[Enter]");
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
    expect(document.activeElement).toBe(projects());
  });

  it("renders a router link with asChild; the rail tooltip names it without copying it", () => {
    const routerLink = h(m.SidebarLink, { asChild: true, icon, badge: "2" }, h("a", { href: "#router", "data-router": "" }, "Router"));
    render(
      h(
        m.SidebarLayout,
        { defaultCollapsed: true },
        h(m.Sidebar, {}, h(m.SidebarContent, {}, h(m.SidebarMenu, {}, h(m.SidebarItem, {}, routerLink)))),
      ),
    );
    // getByRole throws unless exactly one link matches.
    const anchor = screen.getByRole("link", { name: /Router/, hidden: true });
    expect(anchor.hasAttribute("data-router")).toBe(true);
    expect(anchor.getAttribute("data-slot")).toBe("sidebar-link");
    expect(anchor.querySelector('[data-part="label"]')!.textContent).toBe("Router");
    expect(anchor.querySelector('[data-part="badge"]')!.textContent).toBe("2");
    expect(document.getElementById(anchor.getAttribute("aria-describedby")!)!.textContent).toBe("Router");
  });

  it("accepts a lazy asChild link from a server component: one link, not a link inside a link", () => {
    const { node } = lazyElement(h("a", { href: "#router", "data-router": "" }, "Router"));
    render(
      h(
        m.SidebarLayout,
        {},
        h(m.Sidebar, {}, h(m.SidebarContent, {}, h(m.SidebarMenu, {}, h(m.SidebarItem, {}, h(m.SidebarLink, { asChild: true }, node))))),
      ),
    );
    const anchor = screen.getByRole("link", { name: "Router", hidden: true });
    expect(anchor.hasAttribute("data-router")).toBe(true);
    expect(anchor.getAttribute("data-slot")).toBe("sidebar-link");
    expect(anchor.querySelector('[data-part="label"]')!.textContent).toBe("Router");
  });

  it("discloses a submenu with Enter and Space; content unmounts while closed", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(shell({}, {}, { submenu: { onOpenChange } }));
    const button = projects();
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.hasAttribute("aria-controls")).toBe(false);
    expect(link("Alpha")).toBeNull();

    button.focus();
    await user.keyboard("[Enter]");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(button.getAttribute("aria-controls")!)).toContainElement(link("Alpha"));
    expect(button.closest('[data-slot="sidebar-item"]')!.getAttribute("data-state")).toBe("open");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);

    await user.keyboard("[Space]");
    expect(link("Alpha")).toBeNull();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("follows a controlled submenu", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(shell({}, {}, { submenu: { open: true, onOpenChange } }));
    await user.click(projects());
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(link("Alpha")).not.toBeNull();
    rerender(shell({}, {}, { submenu: { open: false, onOpenChange } }));
    expect(link("Alpha")).toBeNull();
    expect(projects().getAttribute("aria-expanded")).toBe("false");
  });

  it("lets a handler keep a submenu trigger from toggling", async () => {
    const user = userEvent.setup();
    render(
      h(
        m.SidebarLayout,
        {},
        h(
          m.Sidebar,
          {},
          h(
            m.SidebarMenu,
            {},
            h(
              m.SidebarSubmenu,
              {},
              h(m.SidebarSubmenuTrigger, { onClick: (event: Event) => event.preventDefault() }, "Projects"),
              h(m.SidebarSubmenuContent, {}, h(m.SidebarItem, {}, h(m.SidebarLink, { href: "#alpha" }, "Alpha"))),
            ),
          ),
        ),
      ),
    );
    await user.click(projects());
    expect(projects().getAttribute("aria-expanded")).toBe("false");
  });

  it("doesn't report a panel change on mount (controlled open on desktop)", () => {
    const onOpenChange = vi.fn();
    render(shell({ open: true, onOpenChange }));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("lets a handler prevent the toggle", async () => {
    const user = userEvent.setup();
    render(shell({}, {}, { trigger: { onClick: (event: Event) => event.preventDefault() } }));
    await user.click(trigger());
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
  });
});

describe("Sidebar on mobile", () => {
  it("starts closed and inert, with the overlay hidden", () => {
    stubNarrowViewport();
    render(shell({ defaultCollapsed: true }));
    expect(sidebar().getAttribute("data-state")).toBe("closed");
    expect(sidebar().hasAttribute("inert")).toBe(true);
    expect(sidebar().hasAttribute("role")).toBe(false);
    expect(document.querySelector('[data-slot="sidebar-overlay"]')!.getAttribute("data-state")).toBe("closed");
    // Desktop collapse doesn't apply to the panel
    expect(link("Dashboard")!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("opens as a modal dialog: scroll locked, focus inside, overlay shown", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(shell({ onOpenChange }, { "aria-label": "Workspace" }));
    await user.click(trigger());

    const dialog = screen.getByRole("dialog", { name: "Workspace" });
    expect(dialog).toBe(sidebar());
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.hasAttribute("inert")).toBe(false);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(document.body.style.overflow).toBe("hidden");
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.querySelector('[data-slot="sidebar-overlay"]')!.getAttribute("data-state")).toBe("open");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    render(shell());
    await user.click(trigger());
    await user.keyboard("[Escape]");
    expect(sidebar().getAttribute("data-state")).toBe("closed");
    expect(document.activeElement).toBe(trigger());
    expect(document.body.style.overflow).toBe("");
  });

  it("closes on a click outside (the overlay)", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    render(shell());
    await user.click(trigger());
    fireEvent.pointerDown(document.querySelector('[data-slot="sidebar-overlay"]')!);
    expect(sidebar().getAttribute("data-state")).toBe("closed");
  });

  it("closes when a link is followed, returning focus to the trigger", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    render(shell());
    await user.click(trigger());
    await user.click(link("Dashboard")!);
    expect(sidebar().getAttribute("data-state")).toBe("closed");
    expect(document.activeElement).toBe(trigger());
  });

  it("stays open when a link's handler prevents default", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    render(shell({}, {}, { link: { onClick: (event: Event) => event.preventDefault() } }));
    await user.click(trigger());
    await user.click(link("Dashboard")!);
    expect(sidebar().getAttribute("data-state")).toBe("open");
  });

  it("starts open with defaultOpen, without reporting a change", () => {
    stubNarrowViewport();
    const onOpenChange = vi.fn();
    render(shell({ defaultOpen: true, onOpenChange }));
    expect(sidebar().getAttribute("data-state")).toBe("open");
    expect(document.body.style.overflow).toBe("hidden");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes the panel when the viewport grows past the breakpoint", async () => {
    const resize = stubResizableViewport(true);
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(shell({ onOpenChange }));
    await user.click(trigger());
    expect(sidebar().getAttribute("data-state")).toBe("open");
    resize(false);
    expect(sidebar().getAttribute("data-state")).toBe("expanded");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(document.body.style.overflow).toBe("");
    resize(true);
    expect(sidebar().getAttribute("data-state")).toBe("closed");
  });

  it("treats every trigger as part of the panel: any of them closes it, Escape returns to the one used", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    render(shell({}, {}, { headerTrigger: true }));
    const menu = screen.getByRole("button", { name: "Menu", hidden: true });
    await user.click(menu);
    expect(sidebar().getAttribute("data-state")).toBe("open");
    await user.keyboard("[Escape]");
    expect(document.activeElement).toBe(menu);

    await user.click(trigger());
    await user.click(menu);
    expect(sidebar().getAttribute("data-state")).toBe("closed");
  });

  it("keeps Tab inside the open panel", async () => {
    stubNarrowViewport();
    const user = userEvent.setup();
    render(shell());
    await user.click(trigger());
    for (let i = 0; i < 6; i += 1) {
      await user.tab();
      expect(sidebar().contains(document.activeElement)).toBe(true);
    }
  });
});


/** jsdom has no AnimationEvent, so testing-library drops `animationName`: attach it by hand. */
const animation = (type: "animationend" | "animationcancel", animationName: string) =>
  Object.assign(new Event(type), { animationName });

describe("Sidebar submenu motion", () => {
  const content = () => document.querySelector<HTMLElement>('[data-slot="sidebar-submenu-content"]');
  // jsdom has no stylesheet: an inline animation stands in for the recipe's prism-collapse
  const animated = { style: { animationName: "prism-collapse", animationDuration: "200ms" } };

  it("doesn't animate a submenu that starts open", () => {
    render(shell({}, {}, { submenu: { defaultOpen: true } }));
    expect(content()).not.toBeNull();
    expect(content()!.hasAttribute("data-state")).toBe(false);
  });

  it("grows open with its measured height and stays mounted while it collapses", async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(48);
    render(shell({}, {}, { content: animated }));

    await user.click(projects());
    expect(content()!.getAttribute("data-state")).toBe("open");
    expect(content()!.style.getPropertyValue("--prism-collapse-height")).toBe("48px");
    // The caller's inline style survives the measurement
    expect(content()!.style.animationName).toBe("prism-collapse");

    await user.click(projects());
    expect(projects().getAttribute("aria-expanded")).toBe("false");
    expect(content()!.getAttribute("data-state")).toBe("closed");
    expect(link("Alpha")).not.toBeNull();

    fireEvent(content()!, animation("animationend", "prism-collapse"));
    expect(content()).toBeNull();
    vi.restoreAllMocks();
  });

  it("reopening mid-collapse keeps the same content open", async () => {
    const user = userEvent.setup();
    render(shell({}, {}, { content: animated }));
    await user.click(projects());
    await user.click(projects());
    expect(content()!.getAttribute("data-state")).toBe("closed");
    await user.click(projects());
    expect(content()!.getAttribute("data-state")).toBe("open");
    fireEvent(content()!, animation("animationend", "prism-collapse"));
    expect(content()).not.toBeNull();
  });

  it("closing mid-expand still collapses: the cancelled expand doesn't end the exit", async () => {
    const user = userEvent.setup();
    render(shell({}, {}, { content: animated }));
    await user.click(projects());
    await user.click(projects());
    fireEvent(content()!, animation("animationcancel", "prism-expand"));
    expect(content()!.getAttribute("data-state")).toBe("closed");
    fireEvent(content()!, animation("animationend", "prism-collapse"));
    expect(content()).toBeNull();
  });
});

describe("Sidebar collapseBelow changes", () => {
  it("collapseBelow 768 -> 0 -> 400 at 500px never shows the mobile layout after 0", () => {
    stubViewportWidth(500);
    const opens: boolean[] = [];
    const app = (collapseBelow: number) =>
      h(
        m.SidebarLayout,
        { collapseBelow, onOpenChange: (v: boolean) => opens.push(v) },
        h(m.Sidebar, {}, "nav"),
        h(m.SidebarInset, {}, "main"),
      );
    const { rerender, container } = render(app(768));
    rerender(app(0));
    opens.length = 0;

    const states: string[] = [];
    const record = (records: MutationRecord[]) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        states.push(`${el.getAttribute("data-slot")}=${el.getAttribute("data-state")}`);
      }
    };
    const observer = new MutationObserver(record);
    observer.observe(container, { attributes: true, subtree: true, attributeFilter: ["data-state"] });
    rerender(app(400));
    record(observer.takeRecords());
    observer.disconnect();

    expect(states).toEqual([]);
    expect(opens).toEqual([]);
  });
});
