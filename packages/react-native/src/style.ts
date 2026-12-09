/**
 * Resolved box -> React Native style (pure). The resolver leaves the parts
 * that need the platform or the parent to the runtime: display lowering,
 * outline and shadow shapes, and the capability table.
 */
import type { Capabilities } from "./capabilities";

export interface StyleContext {
  /** How the parent lays out children on the web: as flex items or as block flow */
  parentFlow: Flow;
  /** The inherited text-align, which places inline boxes in block flow */
  textAlign?: string;
  capabilities: Pick<Capabilities, "boxShadow">;
}

export type Flow = "flex" | "block";

/** The flow a box gives its children; no display means a block box. */
export function flowOf(display: unknown): Flow {
  return display === "flex" || display === "inline-flex" ? "flex" : "block";
}

export interface NativeStyleResult {
  style: Record<string, unknown>;
  /** Properties dropped by the capability table, for the report */
  dropped: ReadonlyArray<"boxShadow">;
}

interface Outline {
  width: number;
  style: string;
  color: string;
}

interface Layer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

/**
 * Inline boxes (A5). Inside a flex container the web makes an inline-flex
 * child a plain flex item (stretched or aligned by the parent), which is
 * what RN does already. Inside block flow it shrinks to its content and sits
 * where text-align puts it; RN would stretch it, so place it explicitly.
 */
const INLINE_PLACEMENT: Record<string, string> = { center: "center", right: "flex-end" };

function display(value: unknown, ctx: StyleContext): Record<string, unknown> {
  switch (value) {
    case "flex":
    case "block":
      return { display: "flex" };
    case "none":
      return { display: "none" };
    case "inline-flex":
    case "inline-block":
      if (ctx.parentFlow === "flex") return { display: "flex" };
      return { display: "flex", alignSelf: INLINE_PLACEMENT[ctx.textAlign ?? ""] ?? "flex-start" };
    default:
      throw new Error(`[prism] display ${JSON.stringify(value)} has no native lowering.`);
  }
}

function outline(value: Outline | null): Record<string, unknown> {
  if (value === null) return { outlineWidth: 0 };
  return { outlineWidth: value.width, outlineStyle: value.style, outlineColor: value.color };
}

function shadow(layers: Layer[]): Record<string, unknown> {
  return {
    boxShadow: layers.map((l) => ({
      offsetX: l.x,
      offsetY: l.y,
      blurRadius: l.blur,
      spreadDistance: l.spread,
      color: l.color,
    })),
  };
}

export function toNativeStyle(box: Readonly<Record<string, unknown>>, ctx: StyleContext): NativeStyleResult {
  let style: Record<string, unknown> = {};
  const dropped: "boxShadow"[] = [];
  for (const [property, value] of Object.entries(box)) {
    if (property === "display") style = { ...style, ...display(value, ctx) };
    else if (property === "outline") style = { ...style, ...outline(value as Outline | null) };
    else if (property === "boxShadow") {
      const layers = value as Layer[];
      if (ctx.capabilities.boxShadow === "drop") {
        if (layers.length) dropped.push("boxShadow");
      } else style = { ...style, ...shadow(layers) };
    } else style = { ...style, [property]: value };
  }
  // An explicit alignSelf in the recipe wins over the inline-box default
  if ("alignSelf" in box) style = { ...style, alignSelf: box.alignSelf };
  return { style, dropped };
}
