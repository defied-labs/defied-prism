import { type Browser, chromium, type Locator, type Page } from "playwright";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { type App, bundle, type Framework, open, type OpenOptions } from "./app";

let app: App;
let browser: Browser;
const pages: Page[] = [];

const focusedText = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    return el === document.body ? "<body>" : (el.getAttribute("aria-label") ?? el.textContent);
  });

/** Runs `render` with a clock that throws when read: a prerender has no "now" (Next.js fails the build on it). */
async function withoutClock<T>(render: () => Promise<T>): Promise<T> {
  const RealDate = globalThis.Date;
  globalThis.Date = class extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) throw new Error("read the clock while prerendering");
      super(...(args as [number]));
    }
    static override now(): number {
      throw new Error("read the clock while prerendering");
    }
  } as DateConstructor;
  try {
    return await render();
  } finally {
    globalThis.Date = RealDate;
  }
}

/** What a user can do with the components, in one framework (one test file each, so they run in parallel). */
export function describeBehavior(framework: Framework, strict = false): void {
  beforeAll(async () => {
    [browser, app] = await Promise.all([chromium.launch(), bundle(framework)]);
  }, 120_000);
  afterEach(async () => {
    await Promise.all(pages.splice(0).map((page) => page.close()));
  });
  afterAll(async () => {
    await browser?.close();
    app?.dispose();
  });

  const show = async (scene: string, options: OpenOptions = {}) => {
    const opened = await open(browser, app, scene, { strict, ...options });
    pages.push(opened.page);
    return opened;
  };

  describe("Button", () => {
    /** Presses the button, moves the pointer to (x, y) and releases there */
    const pressThenReleaseAt = async (page: Page, x: number, y: number) => {
      await page.getByRole("button", { name: "Delete" }).hover();
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 5 });
      await page.mouse.up();
    };

    it("doesn't click when the pointer is released off the button", async () => {
      const { page } = await show("button");
      await pressThenReleaseAt(page, 500, 300);
      expect(await page.locator("output").textContent()).toBe("0");
    });

    it("isn't left pressed, and still clicks, after a cancelled press", async () => {
      const { page } = await show("button");
      await pressThenReleaseAt(page, 500, 300);
      const button = page.getByRole("button", { name: "Delete" });
      expect(await button.getAttribute("data-state")).not.toBe("pressed");
      await button.click();
      await button.press("Enter");
      expect(await page.locator("output").textContent()).toBe("2");
    });
  });

  describe.each(["dialog", "drawer"])("%s", (scene) => {
    const show_ = async () => {
      const opened = await show(scene);
      await opened.page.getByRole("button", { name: "Open" }).click();
      await opened.page.getByRole("dialog").waitFor();
      return opened;
    };

    it.each(["Escape", "the close button", "an outside click"])("returns focus to the trigger when closed by %s", async (how) => {
      const { page } = await show_();
      expect(await focusedText(page)).toBe("First");
      if (how === "Escape") await page.keyboard.press("Escape");
      else if (how === "the close button") await page.getByRole("button", { name: "Done" }).click();
      else await page.mouse.click(5, 395);
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await expect.poll(() => focusedText(page)).toBe("Open");
    });

    it("returns focus to the trigger when an autofocus field took it first", async () => {
      const { page } = await show(`${scene}-autofocus`);
      await page.getByRole("button", { name: "Open" }).click();
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await expect.poll(() => focusedText(page)).toBe("Open");
    });

    it("returns focus to a trigger that didn't get it when clicked (Safari)", async () => {
      const { page } = await show(scene);
      await page.getByRole("button", { name: "Open" }).evaluate((el: HTMLElement) => el.click());
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await expect.poll(() => focusedText(page)).toBe("Open");
    });

    it("keeps focus where the user is typing when a dismiss prop changes", async () => {
      const { page } = await show_();
      await page.getByLabel("Second").click();
      await page.keyboard.type("hello");
      expect(await page.getByLabel("Second").inputValue()).toBe("hello");
      expect(await page.getByLabel("First").inputValue()).toBe("");
    });

    it("follows the dismiss props while open", async () => {
      const { page } = await show_();
      await page.getByLabel("Second").fill("locked");
      await page.mouse.click(5, 395);
      await page.keyboard.press("Escape");
      expect(await page.getByRole("dialog").count()).toBe(1);
      await page.getByLabel("Second").fill("");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    });

    it("hydrates while closed, then opens", async () => {
      const server = await app.render(scene, strict);
      const { page, errors } = await show(scene, { server });
      await page.getByRole("button", { name: "Open" }).click();
      await page.getByRole("dialog").waitFor();
      expect(await focusedText(page)).toBe("First");
      expect(errors).toEqual([]);
    });

    it("hydrates when it starts open, then works as a modal", async () => {
      const server = await app.render(`${scene}-open`, strict);
      const { page, errors } = await show(`${scene}-open`, { server });
      await page.getByRole("dialog").waitFor();
      expect(errors).toEqual([]);
      await expect.poll(() => focusedText(page)).toBe("Name");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    });
  });

  describe("Dialog focus", () => {
    it.each([true, false])("returns to the outer trigger when both dialogs close at once (animated: %s)", async (motion) => {
      const { page } = await show("dialog-nested", { motion });
      await page.getByRole("button", { name: "Open" }).click();
      await page.getByRole("button", { name: "More" }).click();
      await page.getByRole("button", { name: "Close all" }).click();
      await page.getByRole("dialog").first().waitFor({ state: "detached" });
      await expect.poll(() => focusedText(page)).toBe("Open");
    });

    it("returns when the dialog is only rendered while open", async () => {
      const { page } = await show("dialog-mounted");
      await page.getByRole("button", { name: "Open" }).click();
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await expect.poll(() => focusedText(page)).toBe("Open");
    });

    it("stays where the app moved it on close", async () => {
      const { page } = await show("dialog-then-search");
      await page.getByRole("button", { name: "Open" }).click();
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(await focusedText(page)).toBe("Search");
    });
  });

  describe("Combobox value", () => {
    const show_ = async (scene = "combobox-form") => {
      const { page } = await show(scene);
      const input = page.getByRole("combobox");
      const press = (name: string) => page.getByRole("button", { name }).click();
      const sent = async () => {
        await press("Send");
        return page.locator("output").textContent();
      };
      await expect.poll(() => input.inputValue()).toBe("Apple");
      return { page, input, press, sent };
    };

    it("keeps a controlled value that the app doesn't change", async () => {
      const { page, input, sent } = await show_("combobox-locked");
      await input.click();
      await page.getByRole("option", { name: "Banana" }).click();
      await expect.poll(() => input.inputValue()).toBe("Apple");
      expect(await sent()).toBe("sent:a");
      await input.click();
      expect(await page.getByRole("option", { selected: true }).textContent()).toBe("Apple");
    });

    it("shows a value's text once its option loads, and keeps it when the option goes", async () => {
      const { input, press, sent } = await show_();
      await press("Pick Date");
      await press("Load Date");
      await expect.poll(() => input.inputValue()).toBe("Date");
      await press("Unload");
      expect(await input.inputValue()).toBe("Date");
      expect(await sent()).toBe("sent:d");
      await press("Reset");
      expect(await input.inputValue()).toBe("");
      expect(await sent()).toBe("sent:");
    });

    it("goes back to the selected option when text that isn't one is left behind", async () => {
      const { page, input, press, sent } = await show_();
      await input.fill("zzz");
      await page.keyboard.press("Tab");
      await expect.poll(() => input.inputValue()).toBe("Apple");
      await input.fill("Ban");
      await page.keyboard.press("Escape");
      expect(await input.inputValue()).toBe("Ban");
      expect(await sent()).toBe("sent:a");
      expect(await input.inputValue()).toBe("Apple");
      await press("Reset");
      await input.fill("zzz");
      await page.keyboard.press("Tab");
      await expect.poll(() => input.inputValue()).toBe("");
    });

    it("doesn't submit with Enter while the text isn't the selected option", async () => {
      const { page, input } = await show_();
      await input.fill("zzz");
      await page.keyboard.press("Enter");
      expect(await input.inputValue()).toBe("Apple");
      expect(await page.locator("output").textContent()).toBe("");
      await page.keyboard.press("Enter");
      await expect.poll(() => page.locator("output").textContent()).toBe("sent:a");
    });

    it("leaves Enter to an input method that is composing text", async () => {
      const { page, input } = await show_();
      await input.fill("ばなな");
      const prevented = await input.evaluate((el) => {
        const enter = new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true });
        return !el.dispatchEvent(enter);
      });
      expect(prevented).toBe(false);
      expect(await input.inputValue()).toBe("ばなな");
      await page.keyboard.press("Enter");
      await expect.poll(() => input.inputValue()).toBe("Apple");
    });

    const showWithOutput = async (scene: string) => {
      const { page } = await show(scene);
      const input = page.getByRole("combobox");
      await expect.poll(() => input.inputValue()).toBe("Apple");
      return { page, input, output: () => page.locator("output").textContent() };
    };

    it("shows the picked item when the app moves focus as it is picked", async () => {
      const { page, input, output } = await showWithOutput("combobox-focus-next");
      await input.fill("Ban");
      await page.getByRole("option", { name: "Banana" }).click();
      await expect.poll(output).toBe("b|Ban,Banana");
      expect(await input.inputValue()).toBe("Banana");
      expect(await focusedText(page)).toBe("Next");
    });

    it("lets the app turn the typed text into an item on blur", async () => {
      const { page, input, output } = await showWithOutput("combobox-create");
      await input.fill("Kiwi");
      await page.keyboard.press("Tab");
      await expect.poll(output).toBe("new|Kiwi");
      expect(await input.inputValue()).toBe("Kiwi");
    });

    it("shows a picked item that is gone by the time its value arrives", async () => {
      const { page, input, output } = await showWithOutput("combobox-search");
      await input.click();
      await page.getByRole("option", { name: "Banana" }).click();
      await expect.poll(output).toBe("b");
      expect(await input.inputValue()).toBe("Banana");
    });

    it("shows a value the app sets while text is typed", async () => {
      const { page, input, output } = await showWithOutput("combobox-long");
      await input.fill("Ban");
      await page.getByRole("button", { name: "Clear" }).click();
      await expect.poll(output).toBe("none");
      expect(await input.inputValue()).toBe("");
      await input.fill("Ban");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Pick Cherry" }).evaluate((el: HTMLElement) => el.click());
      await expect.poll(() => input.inputValue()).toBe("Cherry");
    });

    it("isn't left with typed text by tabbing past a long list, or from inside the Combobox", async () => {
      const { page, input } = await showWithOutput("combobox-long");
      await input.fill("n");
      expect(await page.getByRole("listbox").evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      await page.keyboard.press("Tab");
      expect(await focusedText(page)).toBe("Clear");
      await page.keyboard.press("Tab");
      expect(await focusedText(page)).toBe("Pick Cherry");
      await expect.poll(() => input.inputValue()).toBe("Apple");
      expect(await page.getByRole("listbox").count()).toBe(0);
    });

    it("keeps typed text when the window loses focus", async () => {
      const { page, input } = await show_();
      await input.fill("Ban");
      // What a window switch sends: a blur that leaves the input the active element
      await input.evaluate((el) => {
        el.dispatchEvent(new FocusEvent("blur"));
        el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      });
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(await input.inputValue()).toBe("Ban");
    });

    it("clears the selection when the text is cleared", async () => {
      const { page, input, sent } = await show_();
      await input.fill("");
      await page.keyboard.press("Tab");
      expect(await input.inputValue()).toBe("");
      expect(await sent()).toBe("sent:");
    });
  });

  describe("Calendar", () => {
    it.each(["calendar", "calendar-value"])("%s: prerenders without the clock and hydrates on a later day", async (scene) => {
      const server = await withoutClock(() => app.render(scene, strict));
      expect(server.html).not.toContain('aria-current="date"');
      const { page, errors } = await show(scene, { server, now: "2026-03-17T12:00:00Z" });
      const today = page.locator('[aria-current="date"]');
      await today.waitFor();
      expect(await today.getAttribute("data-date")).toBe("2026-03-17");
      expect(await page.locator('[data-slot="calendar-heading"]').textContent()).toContain("March 2026");
      expect(errors).toEqual([]);
    });

    it("keeps its size when today's month appears", async () => {
      const server = await app.render("calendar", strict);
      const height = (page: Page) => page.locator('[data-slot="calendar"]').evaluate((el) => el.getBoundingClientRect().height);
      const before = await browser.newPage({ viewport: { width: 600, height: 400 } });
      pages.push(before);
      await before.setContent(`<!doctype html><style>${app.css}</style><body style="margin:0">${server.html}`);
      // A five-week month, like most
      const { page } = await show("calendar", { server, now: "2026-04-17T12:00:00Z" });
      await page.locator('[aria-current="date"]').waitFor();
      expect(await height(page)).toBe(await height(before));
    });
  });

  describe("popups", () => {
    const POPUPS: Record<string, { open: (page: Page) => Promise<void>; popup: string; inside: string }> = {
      select: { open: (page) => page.getByRole("combobox").click(), popup: '[role="listbox"]', inside: '[role="option"]' },
      combobox: { open: (page) => page.getByRole("combobox").click(), popup: '[role="listbox"]', inside: '[role="option"]' },
      menu: { open: (page) => page.getByRole("button").click(), popup: '[role="menu"]', inside: '[role="menuitem"]' },
      popover: { open: (page) => page.getByRole("button").click(), popup: '[role="dialog"]', inside: "button" },
      tooltip: { open: (page) => page.getByRole("button").hover(), popup: '[role="tooltip"]', inside: ":scope" },
    };
    const names = Object.keys(POPUPS);

    // Positioned a few microtasks later, always before the next paint
    const painted = (page: Page) =>
      page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    /** `name`: a popup, or a variation on it ("popover-arrow") */
    const openPopup = async (name: string, place: string, options: OpenOptions = {}) => {
      const { page, errors } = await show(name, { place, ...options });
      const kind = POPUPS[name.split("-")[0]!]!;
      await kind.open(page);
      const popup = page.locator(kind.popup);
      await popup.waitFor();
      await painted(page);
      return { page, popup, errors };
    };
    const boxOf = async (locator: Locator) => (await locator.boundingBox())!;
    /** Nothing covers or clips it: the browser finds each item at its own centre */
    const reachable = (popup: Locator, inside: string) =>
      popup.evaluate((el, selector) => {
        const items = selector === ":scope" ? [el] : [...el.querySelectorAll(selector)];
        return items.map((item) => {
          const { x, y, width, height } = item.getBoundingClientRect();
          const hit = document.elementFromPoint(x + width / 2, y + height / 2);
          return item.contains(hit);
        });
      }, inside);
    const expectReachable = async (popup: Locator, name: string) => {
      const found = await reachable(popup, POPUPS[name]!.inside);
      expect(found.length).toBeGreaterThan(0);
      expect(found).not.toContain(false);
    };
    const expectInViewport = async (popup: Locator) => {
      const { x, y, width, height } = await boxOf(popup);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(600);
      expect(y + height).toBeLessThanOrEqual(400);
    };

    it.each(names)("%s opens below its trigger when there is room", async (name) => {
      const { page, popup, errors } = await openPopup(name, "margin: 80px 0 0 200px; width: 160px");
      const trigger = await boxOf(page.locator(name === "select" || name === "combobox" ? '[role="combobox"]' : "button").first());
      const box = await boxOf(popup);
      expect(box.y).toBeGreaterThanOrEqual(trigger.y + trigger.height);
      expect(box.y).toBeLessThan(trigger.y + trigger.height + 16);
      expect(errors).toEqual([]);
    });

    it.each(names)("%s flips above its trigger at the bottom of the screen", async (name) => {
      const { page, popup } = await openPopup(name, "position: absolute; bottom: 4px; left: 200px; width: 160px");
      const trigger = await boxOf(page.locator(name === "select" || name === "combobox" ? '[role="combobox"]' : "button").first());
      const box = await boxOf(popup);
      expect(box.y + box.height).toBeLessThanOrEqual(trigger.y);
      await expectInViewport(popup);
      await expectReachable(popup, name);
      expect(await page.evaluate(() => scrollY)).toBe(0);
    });

    it.each(names)("%s stays on screen at the right edge", async (name) => {
      const { popup } = await openPopup(name, "position: absolute; top: 80px; right: 0");
      await expectInViewport(popup);
    });

    it.each(names)("%s isn't clipped by a scrolling container", async (name) => {
      const { page, popup } = await openPopup(name, "overflow-x: auto; width: 200px; margin: 80px 0 0 200px");
      await expectReachable(popup, name);
      expect(await page.getByTestId("place").evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    });

    it.each(names)("%s isn't clipped by a transformed container", async (name) => {
      const { popup } = await openPopup(name, "overflow: hidden; width: 200px; margin: 80px 0 0 200px; transform: translateX(10px)");
      await expectReachable(popup, name);
      await expectInViewport(popup);
    });

    it.each(names)("%s looks the same in the top layer as outside it", async (name) => {
      const look = (popup: Locator) =>
        popup.evaluate((el) => {
          const s = getComputedStyle(el);
          return [s.width, s.height, s.padding, s.borderWidth, s.borderStyle, s.color, s.backgroundColor, s.overflow, s.display];
        });
      const place = "width: 200px; margin: 80px 0 0 200px";
      const plain = await look((await openPopup(name, place)).popup);
      const top = await openPopup(name, `${place}; transform: translateX(10px)`);
      expect(await top.popup.evaluate((el) => el.matches(":popover-open"))).toBe(true);
      expect(await look(top.popup)).toEqual(plain);
    });

    it.each(["select", "combobox"])("%s is as wide as its trigger", async (name) => {
      const { page, popup } = await openPopup(name, "margin: 80px 0 0 200px; width: 230px");
      expect((await boxOf(popup)).width).toBe((await boxOf(page.getByRole("combobox"))).width);
    });

    it("scrolls a list that is taller than the room it has", async () => {
      const { page, popup } = await openPopup("menu", "margin: 80px 0 0 200px");
      await page.setViewportSize({ width: 600, height: 170 });
      await expect.poll(async () => (await boxOf(popup)).height).toBeLessThan(100);
      const { y, height } = await boxOf(popup);
      expect(y + height).toBeLessThanOrEqual(170);
      expect(await popup.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    });

    it("shows the selected option in a list shortened to the room it has", async () => {
      const { page, popup } = await openPopup("select-long", "margin: 60px 0 0 200px; width: 160px", {
        viewport: { width: 600, height: 230 },
      });
      const list = await boxOf(popup);
      const option = await boxOf(page.getByRole("option", { selected: true }));
      expect(option.y).toBeGreaterThanOrEqual(list.y);
      expect(option.y + option.height).toBeLessThanOrEqual(list.y + list.height);
    });

    it.each(["margin: 80px 0 0 200px", "margin: 80px 0 0 200px; transform: translateX(10px)"])("doesn't clip an arrow that sticks out of a popover, until it has to scroll (%s)", async (place) => {
      const { page, popup } = await openPopup("popover-arrow", place);
      expect(await popup.evaluate((el) => getComputedStyle(el).overflowY)).toBe("visible");
      expect(
        await page.getByTestId("arrow").evaluate((el) => {
          const { x, y } = el.getBoundingClientRect();
          return document.elementFromPoint(x + 5, y + 4) === el;
        }),
      ).toBe(true);
      await page.setViewportSize({ width: 600, height: 170 });
      await expect.poll(() => popup.evaluate((el) => getComputedStyle(el).overflowY)).toBe("auto");
    });

    it.each(["popover-right", "tooltip-right"])("%s moves above or below when there is no room beside it", async (name) => {
      const { popup } = await openPopup(name, "margin: 80px 0 0 150px", { viewport: { width: 375, height: 400 } });
      const { x, width } = await boxOf(popup);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(375);
      await expectReachable(popup, "tooltip");
    });

    it.each([
      ["a scrolling container", "overflow-x: auto; width: 200px; margin: 80px 0 0 200px"],
      ["the bottom of the screen", "position: absolute; bottom: 4px; left: 200px; width: 200px"],
    ])("Combobox's \"No results\" is visible in %s", async (_, place) => {
      const { page } = await show("combobox-empty", { place });
      await page.getByRole("combobox").fill("zzz");
      const empty = page.getByRole("status");
      await empty.waitFor();
      await painted(page);
      await expectInViewport(empty);
      await expectReachable(empty, "tooltip");
      expect((await boxOf(empty)).width).toBe((await boxOf(page.getByRole("combobox"))).width);
    });

    it("is covered by a Dialog opened from inside it, even from the top layer", async () => {
      const { page, popup } = await openPopup("popover-dialog", "margin: 80px 0 0 200px; transform: translateX(10px)");
      const inTopLayer = () => popup.first().evaluate((el) => el.matches(":popover-open"));
      expect(await inTopLayer()).toBe(true);
      const before = await boxOf(popup);
      await page.getByRole("button", { name: "Delete" }).click();
      const dialog = page.getByRole("dialog", { name: "Sure?" });
      await dialog.waitFor();
      // Not elementFromPoint: it ignores the popup, which is inert now, even where it is painted on top
      expect(await inTopLayer()).toBe(false);
      await page.getByRole("button", { name: "Yes" }).click();
      await dialog.waitFor({ state: "detached" });
      await expect.poll(inTopLayer).toBe(true);
      await painted(page);
      expect(await boxOf(popup)).toEqual(before);
      await expect.poll(() => focusedText(page)).toBe("Delete");
    });

    it("lines up with the right edge of its trigger on a right-to-left page", async () => {
      const { page, popup } = await openPopup("menu", "position: absolute; top: 80px; left: 300px", { dir: "rtl" });
      const trigger = await boxOf(page.getByRole("button"));
      const box = await boxOf(popup);
      expect(Math.abs(box.x + box.width - (trigger.x + trigger.width))).toBeLessThanOrEqual(1);
    });

    it("animates from its trigger's side once flipped", async () => {
      const origin = async (place: string) => {
        const { popup } = await openPopup("menu", place);
        return popup.evaluate((el) => [el.style.transformOrigin, getComputedStyle(el).getPropertyValue("--prism-roll-y")]);
      };
      expect(await origin("margin: 80px 0 0 200px")).toEqual(["", ""]);
      expect((await origin("position: absolute; bottom: 4px; left: 200px"))[1]).toBe("1");
    });

    it("uses the consumer's inline margin as the gap, and gives it back on close", async () => {
      const { page, popup } = await openPopup("menu-styled", "margin: 80px 0 0 200px");
      const trigger = await boxOf(page.getByRole("button"));
      expect(Math.abs((await boxOf(popup)).y - (trigger.y + trigger.height) - 20)).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await popup.waitFor({ state: "hidden" });
      expect(await popup.evaluate((el) => el.style.marginTop)).toBe("20px");
    });

    it("follows its trigger when the page scrolls", async () => {
      const { page, popup } = await openPopup("popover", "margin: 200px 0 2000px 200px");
      const before = await boxOf(popup);
      await page.evaluate(() => scrollTo(0, 100));
      await expect.poll(async () => (await boxOf(popup)).y).toBe(before.y - 100);
    });

    it("cleans up after closing: reopening works, with no styles left behind", async () => {
      const { page, popup } = await openPopup("menu", "margin: 80px 0 0 200px; transform: translateX(10px)");
      const first = await boxOf(popup);
      await page.keyboard.press("Escape");
      await popup.waitFor({ state: "hidden" });
      expect(await popup.getAttribute("style")).toBeFalsy();
      expect(await popup.getAttribute("popover")).toBeNull();
      await page.getByRole("button").click();
      await popup.waitFor();
      await expect.poll(() => boxOf(popup)).toEqual(first);
    });

    it("a Select inside a Dialog can be used, and Escape closes only the list", async () => {
      const { page } = await show("dialog");
      await page.getByRole("button", { name: "Open" }).click();
      await page.getByRole("combobox").click();
      await page.keyboard.press("Escape");
      await page.getByRole("listbox").waitFor({ state: "hidden" });
      expect(await page.getByRole("dialog").count()).toBe(1);
      await page.getByRole("combobox").click();
      await page.getByRole("option", { name: "Cherry" }).click();
      expect(await page.getByRole("combobox").textContent()).toContain("Cherry");
    });
  });
}
