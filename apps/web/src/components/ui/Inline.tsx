import { forwardRef, type ElementType, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export type InlineElement = "div" | "span" | "section" | "header" | "footer" | "nav" | "ul" | "ol";

export interface InlineProps extends HTMLAttributes<HTMLElement> {
  /** Element to render. */
  as?: InlineElement;
  gap?: "none" | "xs" | "sm" | "md" | "lg" | "xl";
  align?: "start" | "center" | "end" | "baseline" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  /** Wrap items onto new lines (default) or keep them on one line. */
  wrap?: "wrap" | "nowrap";
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "flex flex-row [min-width:0]",
    "variants": {
      "gap": {
        "none": "data-[gap=none]:[gap:0]",
        "xs": "data-[gap=xs]:gap-prism-1",
        "sm": "data-[gap=sm]:gap-prism-2",
        "md": "data-[gap=md]:gap-prism-4",
        "lg": "data-[gap=lg]:gap-prism-6",
        "xl": "data-[gap=xl]:gap-prism-8"
      },
      "align": {
        "start": "data-[align=start]:items-start",
        "center": "data-[align=center]:items-center",
        "end": "data-[align=end]:items-end",
        "baseline": "data-[align=baseline]:items-baseline",
        "stretch": "data-[align=stretch]:items-stretch"
      },
      "justify": {
        "start": "data-[justify=start]:justify-start",
        "center": "data-[justify=center]:justify-center",
        "end": "data-[justify=end]:justify-end",
        "between": "data-[justify=between]:justify-between"
      },
      "wrap": {
        "wrap": "data-[wrap=wrap]:flex-wrap",
        "nowrap": "data-[wrap=nowrap]:flex-nowrap"
      }
    }
  }
});

/** Horizontal flex layout that wraps. */
export const Inline = forwardRef<HTMLElement, InlineProps>(
  (
    { as = "div", gap = "sm", align = "center", justify = "start", wrap = "wrap", className, ...props },
    ref,
  ) => {
    const Tag = as as ElementType;
    const variants = { gap, align, justify, wrap };
    return (
      <Tag
        {...props}
        ref={ref}
        data-slot="inline"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      />
    );
  },
);

Inline.displayName = "Inline";
