import { forwardRef, type ElementType, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export interface SurfaceProps extends HTMLAttributes<HTMLElement> {
  /** Element to render. */
  as?: "div" | "section" | "article" | "aside";
  variant?: "flat" | "raised" | "outlined" | "sunken";
  padding?: "none" | "sm" | "md" | "lg";
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "box-border border border-solid rounded-prism-lg text-prism-fg",
    "variants": {
      "variant": {
        "flat": "data-[variant=flat]:bg-prism-bg data-[variant=flat]:border-transparent data-[variant=flat]:shadow-none",
        "raised": "data-[variant=raised]:bg-prism-bg data-[variant=raised]:border-prism-border data-[variant=raised]:shadow-prism-md",
        "outlined": "data-[variant=outlined]:bg-prism-bg data-[variant=outlined]:border-prism-border data-[variant=outlined]:shadow-none",
        "sunken": "data-[variant=sunken]:bg-prism-bg-subtle data-[variant=sunken]:border-prism-border data-[variant=sunken]:[box-shadow:inset_0_1px_2px_0_rgb(0_0_0_/_0.05)]"
      },
      "padding": {
        "none": "data-[padding=none]:p-0",
        "sm": "data-[padding=sm]:p-prism-3",
        "md": "data-[padding=md]:p-prism-4",
        "lg": "data-[padding=lg]:p-prism-6"
      }
    }
  }
});

/** A themed panel: background, border, radius and elevation. */
export const Surface = forwardRef<HTMLElement, SurfaceProps>(
  ({ as = "div", variant = "outlined", padding = "md", className, ...props }, ref) => {
    const Tag = as as ElementType;
    const variants = { variant, padding };
    return (
      <Tag
        {...props}
        ref={ref}
        data-slot="surface"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      />
    );
  },
);

Surface.displayName = "Surface";
