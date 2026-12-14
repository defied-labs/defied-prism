// @vitest-environment jsdom
import { rmSync } from "node:fs";
import path from "node:path";
import { createElement as h, useState } from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";

const NAMESPACE = "dialog";
let m: Record<string, any>;

beforeAll(async () => {
  m = await loadGenerated("dialog", "tailwind", NAMESPACE);
});
afterEach(cleanup);
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

function profileDialog(dialogProps: Record<string, unknown> = {}, contentProps: Record<string, unknown> = {}) {
  return h(
    m.Dialog,
    dialogProps,
    h(m.DialogTrigger, {}, "Edit profile"),
    h(
      m.DialogContent,
      contentProps,
      h(m.DialogTitle, {}, "Edit profile"),
      h(m.DialogDescription, {}, "Update your public details."),
      h("label", {}, "Name", h("input", { name: "name" })),
      h(m.DialogFooter, {}, h(m.DialogClose, {}, "Cancel"), h("button", {}, "Save")),
    ),
  );
}

function renderPage(dialog = profileDialog()) {
  render(h("main", {}, h("button", {}, "Before"), dialog, h("button", {}, "After")));
  return { trigger: screen.getByRole("button", { name: "Edit profile", hidden: true }) };
}

const dialogEl = () => screen.queryByRole("dialog");

describe("Dialog", () => {
  it("opens from the trigger, which reflects the state", async () => {
    const user = userEvent.setup();
    const { trigger } = renderPage();
    expect(dialogEl()).toBeNull();
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    await user.click(trigger);
    expect(dialogEl()).not.toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(dialogEl()!.id);
  });

  it("is named and described by its title and description", async () => {
    const user = userEvent.setup();
    const { trigger } = renderPage();
    await user.click(trigger);
    const dialog = dialogEl()!;
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog).toHaveAccessibleName("Edit profile");
    expect(dialog).toHaveAccessibleDescription("Update your public details.");
  });

  it("lets caller data-slot win on content and overlay, and merges overlay classes", () => {
    renderPage(profileDialog(
      { defaultOpen: true },
      { "data-slot": "my-content", overlayProps: { "data-slot": "my-overlay", className: "my-overlay-class" } },
    ));
    const overlay = document.querySelector('[data-slot="my-overlay"]')!;
    expect(dialogEl()!.getAttribute("data-slot")).toBe("my-content");
    expect(overlay).not.toBeNull();
    expect(overlay.classList).toContain("my-overlay-class");
    expect(overlay.classList.length).toBeGreaterThan(1);
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
  });

  it("unstyled drops the content recipe classes but keeps the caller's", () => {
    renderPage(profileDialog({ defaultOpen: true }, { unstyled: true, className: "shell" }));
    const dialog = dialogEl()!;
    expect(dialog.className).toBe("shell");
    expect(dialog.hasAttribute("data-size")).toBe(false);
    expect(dialog.getAttribute("data-slot")).toBe("dialog-content");
  });

  it("moves focus in, keeps Tab inside, and returns focus on close", async () => {
    const user = userEvent.setup();
    const { trigger } = renderPage();
    await user.click(trigger);

    const input = screen.getByRole("textbox", { name: "Name" });
    expect(document.activeElement).toBe(input);

    await user.tab(); // Cancel
    await user.tab(); // Save
    await user.tab(); // wraps
    expect(document.activeElement).toBe(input);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save" }));

    await user.keyboard("[Escape]");
    expect(dialogEl()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("makes the rest of the page inert and locks scroll while open", async () => {
    const user = userEvent.setup();
    const { trigger } = renderPage();
    await user.click(trigger);

    const main = document.querySelector("main")!;
    const appRoot = main.parentElement!;
    expect(appRoot.hasAttribute("inert")).toBe(true);
    expect(appRoot.getAttribute("aria-hidden")).toBe("true");
    expect(document.body.style.overflow).toBe("hidden");
    // Only the dialog's buttons are reachable by role now
    expect(screen.queryByRole("button", { name: "Before" })).toBeNull();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(appRoot.hasAttribute("inert")).toBe(false);
    expect(document.body.style.overflow).toBe("");
  });

  it("closes on outside click, but an alertdialog does not", async () => {
    const user = userEvent.setup();
    const { trigger } = renderPage();
    await user.click(trigger);
    await user.click(document.querySelector('[data-slot="dialog-overlay"]')!);
    expect(dialogEl()).toBeNull();

    cleanup();
    renderPage(profileDialog({ defaultOpen: true }, { role: "alertdialog" }));
    await user.click(document.querySelector('[data-slot="dialog-overlay"]')!);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("[Escape]");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("respects closeOnEscape={false}", async () => {
    const user = userEvent.setup();
    renderPage(profileDialog({ defaultOpen: true }, { closeOnEscape: false }));
    await user.keyboard("[Escape]");
    expect(dialogEl()).not.toBeNull();
  });

  it("is controllable", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    function Controlled() {
      const [open, setOpen] = useState(false);
      return h(
        "div",
        {},
        h("span", {}, open ? "is-open" : "is-closed"),
        profileDialog({
          open,
          onOpenChange: (next: boolean) => {
            onOpenChange(next);
            setOpen(next);
          },
        }),
      );
    }
    render(h(Controlled));
    await user.click(screen.getByRole("button", { name: "Edit profile" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByText("is-open", { exact: true })).toBeTruthy();
    await user.keyboard("[Escape]");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("Escape closes only the topmost of nested dialogs", async () => {
    const user = userEvent.setup();
    render(
      h(
        m.Dialog,
        {},
        h(m.DialogTrigger, {}, "Outer"),
        h(
          m.DialogContent,
          {},
          h(m.DialogTitle, {}, "Outer dialog"),
          h(
            m.Dialog,
            {},
            h(m.DialogTrigger, {}, "Inner"),
            h(m.DialogContent, {}, h(m.DialogTitle, {}, "Inner dialog"), h(m.DialogClose, {}, "Close inner")),
          ),
        ),
      ),
    );
    await user.click(screen.getByRole("button", { name: "Outer" }));
    const innerTrigger = screen.getByRole("button", { name: "Inner" });
    await user.click(innerTrigger);
    expect(screen.getByRole("dialog", { name: "Inner dialog" })).toBeInTheDocument();

    await user.keyboard("[Escape]");
    expect(screen.queryByRole("dialog", { name: "Inner dialog" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Outer dialog" })).toBeInTheDocument();
    expect(document.activeElement).toBe(innerTrigger);
  });

  it("supports initialFocus and asChild triggers", async () => {
    const user = userEvent.setup();
    render(
      h(
        m.Dialog,
        {},
        h(m.DialogTrigger, { asChild: true }, h("button", { className: "mine" }, "Delete")),
        h(
          m.DialogContent,
          { role: "alertdialog", initialFocus: () => document.getElementById("cancel") },
          h(m.DialogTitle, {}, "Delete project?"),
          h(m.DialogFooter, {}, h("button", {}, "Delete"), h(m.DialogClose, { id: "cancel" }, "Keep it")),
        ),
      ),
    );
    const trigger = screen.getByRole("button", { name: "Delete" });
    expect(trigger.className).toBe("mine");
    await user.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep it" }));
  });
});

describe("DialogTrigger", () => {
  it("renders a Prism Button by default, forwarding variant and size", async () => {
    const user = userEvent.setup();
    render(h(m.Dialog, {}, h(m.DialogTrigger, {}, "Open"), h(m.DialogContent, { "aria-label": "Details" }, "Body")));
    const trigger = screen.getByRole("button", { name: "Open" });
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.getAttribute("data-slot")).toBe("dialog-trigger");
    expect(trigger.getAttribute("data-variant")).toBe("outline");
    expect(trigger.getAttribute("data-size")).toBe("md");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    cleanup();

    render(h(m.Dialog, {}, h(m.DialogTrigger, { variant: "primary", size: "sm" }, "Open")));
    const sized = screen.getByRole("button", { name: "Open" });
    expect(sized.getAttribute("data-variant")).toBe("primary");
    expect(sized.getAttribute("data-size")).toBe("sm");
  });

  it("asChild renders the consumer's element with the trigger's ARIA", async () => {
    const user = userEvent.setup();
    render(
      h(
        m.Dialog,
        {},
        h(m.DialogTrigger, { asChild: true, variant: "primary" }, h("a", { href: "#more" }, "More")),
        h(m.DialogContent, { "aria-label": "Details" }, "Body"),
      ),
    );
    const link = screen.getByText("More");
    expect(link.tagName).toBe("A");
    expect(link.hasAttribute("data-variant")).toBe(false);
    expect(link.getAttribute("aria-haspopup")).toBe("dialog");
    expect(link.getAttribute("aria-expanded")).toBe("false");
    await user.click(link);
    expect(link.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("DialogClose", () => {
  it("renders a secondary Prism Button by default, or the consumer's element with asChild", async () => {
    const user = userEvent.setup();
    render(
      h(
        m.Dialog,
        { defaultOpen: true },
        h(
          m.DialogContent,
          { "aria-label": "Settings" },
          h(m.DialogClose, {}, "Cancel"),
          h(m.DialogClose, { asChild: true }, h("a", { href: "#done" }, "Done")),
        ),
      ),
    );
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel.getAttribute("data-slot")).toBe("dialog-close");
    expect(cancel.getAttribute("data-variant")).toBe("secondary");
    const done = screen.getByText("Done");
    expect(done.tagName).toBe("A");
    expect(done.hasAttribute("data-variant")).toBe(false);
    await user.click(done);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("grows out of the trigger that opened it", async () => {
    const user = userEvent.setup();
    const { trigger } = renderPage();
    // jsdom has no layout; place the trigger at the viewport's top-left
    trigger.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 }) as DOMRect;
    await user.click(trigger);
    const style = dialogEl()!.style;
    expect(style.getPropertyValue("--prism-zoom-x")).toBe(`${Math.round(50 - window.innerWidth / 2)}px`);
    expect(style.getPropertyValue("--prism-zoom-y")).toBe(`${Math.round(20 - window.innerHeight / 2)}px`);
    expect(dialogEl()!.getAttribute("data-state")).toBe("open");
  });
  it("a controlled open grows out of the focused opener, not an autoFocus field inside", () => {
    const app = (open: boolean) =>
      h(
        "main",
        {},
        h("button", { id: "opener" }, "Open"),
        h(m.Dialog, { open }, h(m.DialogContent, { "aria-label": "D" }, h("input", { autoFocus: true }))),
      );
    const { rerender } = render(app(false));
    const opener = document.getElementById("opener")!;
    opener.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 }) as DOMRect;
    const inputRect = vi
      .spyOn(HTMLInputElement.prototype, "getBoundingClientRect")
      .mockReturnValue({ left: 400, top: 300, width: 200, height: 20 } as DOMRect);
    opener.focus();
    try {
      act(() => rerender(app(true)));
    } finally {
      inputRect.mockRestore();
    }
    expect(document.activeElement?.tagName).toBe("INPUT");
    const style = dialogEl()!.style;
    expect(style.getPropertyValue("--prism-zoom-x")).toBe(`${Math.round(50 - window.innerWidth / 2)}px`);
    expect(style.getPropertyValue("--prism-zoom-y")).toBe(`${Math.round(20 - window.innerHeight / 2)}px`);
  });

  it("keeps its origin when the consumer's style changes while open; the consumer's value wins", async () => {
    const user = userEvent.setup();
    const page = (style: Record<string, string>) => profileDialog({}, { style });
    const { rerender } = render(page({ "--prism-zoom-x": "7px", color: "red" }));
    const trigger = screen.getByRole("button", { name: "Edit profile" });
    trigger.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40 }) as DOMRect;
    await user.click(trigger);
    expect(dialogEl()!.style.getPropertyValue("--prism-zoom-x")).toBe("7px");

    rerender(page({ color: "blue" }));
    const style = dialogEl()!.style;
    expect(style.color).toBe("blue");
    expect(style.getPropertyValue("--prism-zoom-x")).toBe(`${Math.round(50 - window.innerWidth / 2)}px`);
    expect(style.getPropertyValue("--prism-zoom-y")).toBe(`${Math.round(20 - window.innerHeight / 2)}px`);
  });
});
