import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeBrowser, measure, openBrowser } from "./harness";

/**
 * measure() must not depend on wall-clock time. A finite animation with no
 * fill disappears from getAnimations() once it ends; before the page's
 * timeline was frozen, a radio indicator's fade-in could end while
 * page.hover() waited for actionability, and its keyframes read as "".
 * A 1ms animation makes that race certain instead of load-dependent.
 */
const CSS = `
@keyframes harness-fade { from { opacity: 0 } to { opacity: 1 } }
.short { animation: harness-fade 1ms }
.instant { animation: harness-fade 0ms }
.fades { color: rgb(0, 0, 0); transition: color 10s linear }
.fades:hover { color: rgb(255, 0, 0) }
`;
const HTML = '<div class="short fades">a</div><div class="instant">b</div>';
const SELECTORS = { short: ".short", instant: ".instant" };
const FRAMES = "0 opacity 0; 1 opacity 1";

describe("harness: measurements don't depend on elapsed time", () => {
  beforeAll(openBrowser, 60_000);
  afterAll(closeBrowser);

  it("keeps a short animation's keyframes however long the page takes", async () => {
    // Real time passes between rendering and reading; the animation must not
    const m = await measure(CSS, { html: HTML }, SELECTORS, ["color"]);
    expect(m.short!.animationKeyframes).toBe(FRAMES);
  });

  it("keeps them across a hover's actionability wait", async () => {
    const m = await measure(CSS, { html: HTML, pointer: "hover" }, SELECTORS, ["color"]);
    expect(m.short!.animationKeyframes).toBe(FRAMES);
    // Transitions are still read at their end, frozen timeline or not
    expect(m.short!.color).toBe("rgba(255, 0, 0, 1)");
  });

  it("still drops an animation with no active duration, as the native driver does", async () => {
    const m = await measure(CSS, { html: HTML }, SELECTORS, ["color"]);
    expect(m.instant!.animationKeyframes).toBe("");
  });
});
