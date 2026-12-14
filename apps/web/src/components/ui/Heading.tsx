import { forwardRef, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
export type HeadingSize = "display" | "xl" | "lg" | "md" | "sm" | "xs";

/** Size used when `size` is omitted. */
export const DEFAULT_HEADING_SIZE: Record<HeadingLevel, HeadingSize> = {
  1: "xl",
  2: "lg",
  3: "md",
  4: "sm",
  5: "xs",
  6: "xs",
};

export interface HeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  /** Document outline level: renders h1-h6. */
  level?: HeadingLevel;
  /** Visual size, independent of level. Defaults from the level. */
  size?: HeadingSize;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "m-0 font-prism-sans text-prism-fg [text-wrap:balance]",
    "variants": {
      "size": {
        "display": "data-[size=display]:text-prism-display data-[size=display]:leading-prism-tight data-[size=display]:font-prism-bold data-[size=display]:[letter-spacing:-0.025em]",
        "xl": "data-[size=xl]:text-prism-3xl data-[size=xl]:leading-prism-tight data-[size=xl]:font-prism-bold data-[size=xl]:[letter-spacing:-0.02em]",
        "lg": "data-[size=lg]:text-prism-2xl data-[size=lg]:leading-prism-tight data-[size=lg]:font-prism-semibold data-[size=lg]:[letter-spacing:-0.015em]",
        "md": "data-[size=md]:text-prism-xl data-[size=md]:leading-prism-snug data-[size=md]:font-prism-semibold data-[size=md]:[letter-spacing:-0.01em]",
        "sm": "data-[size=sm]:text-prism-lg data-[size=sm]:leading-prism-snug data-[size=sm]:font-prism-semibold data-[size=sm]:[letter-spacing:0]",
        "xs": "data-[size=xs]:text-prism-md data-[size=xs]:leading-prism-snug data-[size=xs]:font-prism-semibold data-[size=xs]:[letter-spacing:0]"
      }
    }
  }
});

export const Heading = forwardRef<HTMLHeadingElement, HeadingProps>(
  ({ level = 2, size, className, ...props }, ref) => {
    const Tag = `h${level}` as "h2";
    const variants = { size: size ?? DEFAULT_HEADING_SIZE[level] };
    return (
      <Tag
        {...props}
        ref={ref}
        data-slot="heading"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      />
    );
  },
);

Heading.displayName = "Heading";
