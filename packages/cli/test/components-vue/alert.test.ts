// @vitest-environment jsdom
/** Alert behavior for the Vue target; mirrors test/components/alert.test.tsx. */
import { rmSync } from "node:fs";
import path from "node:path";
import { defineComponent, h, ref } from "vue";
import { cleanup, fireEvent, render, screen } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { generatedRoot, loadGenerated } from "../support/generated";

const NAMESPACE = "alert-vue";
let m: Record<string, any>;

beforeAll(async () => {
  m = await loadGenerated("alert", "tailwind", NAMESPACE, "vue");
});
afterEach(cleanup);
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

const show = (node: () => unknown) => render({ render: node });

function renderAlert(props: Record<string, unknown> = {}) {
  return show(() =>
    h(m.Alert, props, () => [
      h(m.AlertIcon, {}, () => "!"),
      h(m.AlertContent, {}, () => [h(m.AlertTitle, {}, () => "Heads up"), h(m.AlertDescription, {}, () => "Details")]),
      h(m.AlertAction, {}, () => h("button", { type: "button" }, "Retry")),
    ]),
  );
}

describe("Alert (vue)", () => {
  it("is a polite status by default and an assertive alert when urgent", () => {
    renderAlert();
    expect(screen.getByRole("status")).toHaveTextContent("Heads up");
    expect(screen.queryByRole("alert")).toBeNull();
    cleanup();
    renderAlert({ urgent: true, status: "danger" });
    expect(screen.getByRole("alert").getAttribute("data-status")).toBe("danger");
  });

  it("lets consumers override the role", () => {
    renderAlert({ role: "note" });
    expect(screen.getByRole("note")).toBeInTheDocument();
  });

  it("propagates the status to every slot and hides the icon", () => {
    renderAlert({ status: "warning" });
    for (const slot of ["alert", "alert-icon", "alert-content", "alert-title", "alert-description", "alert-action"]) {
      expect(document.querySelector(`[data-slot="${slot}"]`)?.getAttribute("data-status"), slot).toBe("warning");
    }
    expect(document.querySelector('[data-slot="alert-icon"]')?.getAttribute("aria-hidden")).toBe("true");
  });

  it("renders no dismiss button without onDismiss", () => {
    renderAlert();
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  });

  it("dismiss button is named, focusable and calls onDismiss", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    renderAlert({ onDismiss, dismissLabel: "Close message" });
    const button = screen.getByRole("button", { name: "Close message" });
    expect(button.getAttribute("data-slot")).toBe("alert-close");
    // A Prism IconButton, ghost and small
    expect(button.getAttribute("data-variant")).toBe("ghost");
    expect(button.getAttribute("data-size")).toBe("sm");
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(button);
    await user.keyboard("[Enter]");
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});


/** jsdom has no AnimationEvent, so testing-library drops `animationName`: attach it by hand. */
const animation = (type: "animationend" | "animationcancel", animationName: string) =>
  Object.assign(new Event(type), { animationName });

describe("Alert open/close motion (vue)", () => {
  // jsdom has no stylesheet: an inline animation stands in for the recipe's prism-collapse
  // As in the recipe: the fade ends before the collapse does
  const animated = { animationName: "prism-collapse, prism-fade-out", animationDuration: "200ms, 120ms" };
  const alertEl = () => document.querySelector<HTMLElement>('[data-slot="alert"]');

  const Dismissible = defineComponent({
    props: { initial: { type: Boolean, default: true } },
    setup(props) {
      const open = ref(props.initial);
      return () =>
        h("div", {}, [
          h(
            m.Alert,
            { open: open.value, onDismiss: () => (open.value = false), style: animated },
            () => h(m.AlertContent, {}, () => h(m.AlertTitle, {}, () => "Saved")),
          ),
          h("button", { type: "button", onClick: () => (open.value = true) }, "Show"),
        ]);
    },
  });

  it("doesn't animate an alert that starts open", () => {
    render(Dismissible);
    expect(alertEl()).not.toBeNull();
    expect(alertEl()!.hasAttribute("data-state")).toBe(false);
  });

  it("collapses out on dismiss, then unmounts; grows back when reopened", async () => {
    const user = userEvent.setup();
    render(Dismissible);
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(alertEl()!.getAttribute("data-state")).toBe("closed");
    expect(alertEl()!.style.getPropertyValue("--prism-collapse-height")).toMatch(/^\d+px$/);

    // The quicker fade ending doesn't unmount it while it still takes up space
    await fireEvent(alertEl()!, animation("animationend", "prism-fade-out"));
    expect(alertEl()).not.toBeNull();
    await fireEvent(alertEl()!, animation("animationend", "prism-collapse"));
    expect(alertEl()).toBeNull();

    await user.click(screen.getByRole("button", { name: "Show" }));
    expect(alertEl()!.getAttribute("data-state")).toBe("open");
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("renders nothing while open is false", () => {
    render(Dismissible, { props: { initial: false } });
    expect(alertEl()).toBeNull();
  });
});
