import "@testing-library/jest-dom/vitest";

// jsdom lacks AnimationEvent, which every browser has. Without it React
// listens for `webkitAnimationEnd` instead of `animationend`, so onAnimationEnd
// handlers never see the standard event. React reads this when react-dom
// loads, which happens after this setup file.
if (typeof window !== "undefined" && !("AnimationEvent" in window)) {
  class AnimationEvent extends Event {
    readonly animationName: string;
    readonly elapsedTime: number;
    readonly pseudoElement: string;
    constructor(type: string, init: AnimationEventInit = {}) {
      super(type, init);
      this.animationName = init.animationName ?? "";
      this.elapsedTime = init.elapsedTime ?? 0;
      this.pseudoElement = init.pseudoElement ?? "";
    }
  }
  Object.defineProperty(window, "AnimationEvent", { value: AnimationEvent, configurable: true, writable: true });
}
