/**
 * Waits for the exit animation `el` is playing (the one its recipe sets for
 * `data-state="closed"`), then calls `done`. Calls `done` synchronously when
 * nothing animates: no animation, zero duration (reduced motion), or an
 * environment without CSS (tests). Returns a cleanup that cancels the wait.
 */
export function onExitComplete(el: HTMLElement, done: () => void): () => void {
  const view = el.ownerDocument.defaultView;
  const style = view?.getComputedStyle(el);
  const name = style?.animationName ?? "";
  const { ms: longest, name: longestName } =
    name && name !== "none" ? longestAnimation(style!) : { ms: 0, name: "" };
  if (longest <= 0) {
    done();
    return () => {};
  }

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    cleanup();
    done();
  };
  // Only the longest exit animation ends the wait: a shorter one (a quicker
  // fade) ending, or an entrance animation cancelled by the switch to
  // closed, would otherwise unmount the element mid-exit
  const onEnd = (event: AnimationEvent) => {
    if (event.target === el && event.animationName === longestName) finish();
  };
  el.addEventListener("animationend", onEnd);
  el.addEventListener("animationcancel", onEnd);
  // animationend never fires for detached or display:none elements
  const timer = setTimeout(finish, longest + 50);
  function cleanup() {
    el.removeEventListener("animationend", onEnd);
    el.removeEventListener("animationcancel", onEnd);
    clearTimeout(timer);
  }
  return () => {
    finished = true;
    cleanup();
  };
}

/**
 * Sets `--prism-collapse-height` on `el` to its natural height: the height
 * `prism-expand` grows to and `prism-collapse` shrinks from. Measures with
 * animations off, so it reads the settled size even mid-expand, in the
 * element's own box model (border-box includes padding and border).
 */
export function measureCollapse(el: HTMLElement): void {
  const style = el.style;
  const saved = style.cssText;
  style.animation = "none";
  const computed = el.ownerDocument.defaultView?.getComputedStyle(el);
  const height =
    computed?.boxSizing === "border-box"
      ? el.offsetHeight
      : el.clientHeight - toPx(computed?.paddingTop) - toPx(computed?.paddingBottom);
  // Restoring the whole inline style keeps whatever the caller set there
  style.cssText = saved;
  style.setProperty("--prism-collapse-height", `${Math.max(0, height)}px`);
}

function toPx(value: string | undefined): number {
  const n = parseFloat(value ?? "");
  return Number.isNaN(n) ? 0 : n;
}

function toMs(value: string): number {
  const n = parseFloat(value);
  if (Number.isNaN(n)) return 0;
  return value.trim().endsWith("ms") ? n : n * 1000;
}

/** The animation that ends last (CSS repeats shorter duration/delay lists to match the names). */
function longestAnimation(style: CSSStyleDeclaration): { ms: number; name: string } {
  const names = style.animationName.split(",").map((n) => n.trim());
  const durations = style.animationDuration.split(",");
  const delays = style.animationDelay.split(",");
  let longest = { ms: 0, name: "" };
  names.forEach((name, i) => {
    const ms =
      toMs(durations[i % durations.length] ?? "0s") + toMs(delays[i % delays.length] ?? "0s");
    if (ms > longest.ms) longest = { ms, name };
  });
  return longest;
}

/**
 * Offset from the viewport centre to the centre of `el`, as the
 * `--prism-zoom-x` / `--prism-zoom-y` variables `prism-zoom-in` reads, so a
 * centred panel can grow out of (and shrink back into) its trigger.
 */
export function zoomOriginVars(el: Element | null | undefined): Record<string, string> {
  const view = el?.ownerDocument.defaultView;
  if (!el || !view) return {};
  const rect = el.getBoundingClientRect();
  if (!rect.width && !rect.height) return {};
  const x = rect.left + rect.width / 2 - view.innerWidth / 2;
  const y = rect.top + rect.height / 2 - view.innerHeight / 2;
  return { "--prism-zoom-x": `${Math.round(x)}px`, "--prism-zoom-y": `${Math.round(y)}px`, "--prism-zoom-scale": "0.3" };
}
