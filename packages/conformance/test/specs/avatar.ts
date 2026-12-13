/**
 * Avatar as Avatar.tsx renders it: a <span role="img" aria-label> root with
 * data-state (loading, loaded or fallback) and its variants as data-*, and
 * inside it, by status:
 * - loading: the <img> with `hidden` (no data-state) and the fallback
 * - loaded, from cache: the <img> alone, no data-state (no fade)
 * - revealed: loaded after the fallback showed, the <img> with
 *   data-state="open", which runs the fade-in
 * - fallback: no src (or an error), the fallback alone
 * Every slot carries the variants as data-*. The initials are a fixed box,
 * so layout doesn't depend on installed fonts.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("avatar");

export type AvatarStatus = "loading" | "loaded" | "revealed" | "fallback";

export interface AvatarCombination extends Combination {
  status: AvatarStatus;
}

/** A 1x1 PNG: loads synchronously from the data: URI, nothing to fetch */
const SRC =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const STATUSES: AvatarStatus[] = ["loading", "loaded", "revealed", "fallback"];
const DEFAULTS = { size: "md", shape: "circle" };

/** The template renders the <img> in every status but fallback */
const hasImage = (c: AvatarCombination) => c.status !== "fallback";
/**
 * The <img> has a box: while loading it carries `hidden` (display: none),
 * so it has no layout and nothing of it shows; the fallback does. The
 * React Native template must still keep an Image mounted (hidden, e.g. at
 * zero opacity or off-layout) while loading, or the image never loads.
 */
const revealed = (c: AvatarCombination) => hasImage(c) && c.status !== "loading";
const hasFallback = (c: AvatarCombination) => c.status === "loading" || c.status === "fallback";

export const spec: ComponentSpec<AvatarCombination> = {
  name: "avatar",
  recipe,
  elements: {
    root: { selector: '[data-slot="avatar"]', slot: "root", inFlex: false },
    image: {
      selector: '[data-slot="avatar"] [data-slot="avatar-image"]',
      slot: "image",
      parent: "root",
      inFlex: true,
      present: revealed,
      // The image's own data-state="open" (the resolver's `self`)
      self: (c) => (c.status === "revealed" ? ["open"] : []),
    },
    fallback: {
      selector: '[data-slot="avatar"] [data-slot="avatar-fallback"]',
      slot: "fallback",
      parent: "root",
      inFlex: true,
      present: hasFallback,
    },
  },
  combinations: [
    // Every variant value in every status
    ...(["light", "dark"] as const).flatMap((theme) =>
      variantCover(recipe, DEFAULTS).flatMap((variants) => STATUSES.map((status) => ({ theme, variants, status }))),
    ),
    // Reduced motion: the fade's duration token is 0ms, so the image snaps in
    ...(["light", "dark"] as const).map((theme) => ({
      theme,
      variants: DEFAULTS,
      status: "revealed" as const,
      reducedMotion: true,
    })),
  ],
  markup: (classes, c) => {
    const variants = data(c.variants);
    const rootState = c.status === "loading" ? "loading" : c.status === "fallback" ? "fallback" : "loaded";
    const image = hasImage(c)
      ? `<img src="${SRC}" alt=""${c.status === "loading" ? " hidden" : ""} data-slot="avatar-image"` +
        `${c.status === "revealed" ? ' data-state="open"' : ""} ${variants} class="${classes("image", c)}">`
      : "";
    const fallback = hasFallback(c)
      ? `<span aria-hidden="true" data-slot="avatar-fallback" ${variants} class="${classes("fallback", c)}">${BOX(10, 10)}</span>`
      : "";
    return (
      `<div class="${c.theme}"><span role="img" aria-label="Ada Lovelace" data-slot="avatar" data-state="${rootState}" ` +
      `${variants} class="${classes("root", c)}">${image}${fallback}</span></div>`
    );
  },
  // The root's data-state (loading, loaded, fallback) styles nothing; the
  // image's open is its own (`self`)
  rootStates: () => [],
};
