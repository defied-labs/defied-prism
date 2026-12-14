import { forwardRef, type ElementType, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export type StackElement = "div" | "section" | "article" | "aside" | "header" | "footer" | "nav" | "ul" | "ol";

export interface StackProps extends HTMLAttributes<HTMLElement> {
  /** Element to render. */
  as?: StackElement;
  gap?: "none" | "xs" | "sm" | "md" | "lg" | "xl";
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "flex flex-col [min-width:0]",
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
        "stretch": "data-[align=stretch]:items-stretch"
      },
      "justify": {
        "start": "data-[justify=start]:justify-start",
        "center": "data-[justify=center]:justify-center",
        "end": "data-[justify=end]:justify-end",
        "between": "data-[justify=between]:justify-between"
      }
    }
  }
});

/** Vertical flex layout. */
export const Stack = forwardRef<HTMLElement, StackProps>(
  ({ as = "div", gap = "md", align = "stretch", justify = "start", className, ...props }, ref) => {
    const Tag = as as ElementType;
    const variants = { gap, align, justify };
    return (
      <Tag
        {...props}
        ref={ref}
        data-slot="stack"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      />
    );
  },
);

Stack.displayName = "Stack";
