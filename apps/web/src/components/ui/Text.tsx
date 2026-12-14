import { forwardRef, type ElementType, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export interface TextProps extends HTMLAttributes<HTMLElement> {
  /** Element to render. */
  as?: "p" | "span" | "div";
  size?: "lg" | "md" | "sm" | "xs";
  tone?: "body" | "lead" | "muted" | "success" | "warning" | "danger";
  weight?: "regular" | "medium" | "semibold" | "bold";
  /** Single line, cut off with an ellipsis. */
  truncate?: boolean;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "m-0 font-prism-sans",
    "variants": {
      "size": {
        "lg": "data-[size=lg]:text-prism-lg",
        "md": "data-[size=md]:text-prism-md",
        "sm": "data-[size=sm]:text-prism-sm",
        "xs": "data-[size=xs]:text-prism-xs"
      },
      "tone": {
        "body": "data-[tone=body]:text-prism-fg data-[tone=body]:leading-prism-normal",
        "lead": "data-[tone=lead]:text-prism-muted-fg data-[tone=lead]:[line-height:1.625]",
        "muted": "data-[tone=muted]:text-prism-muted-fg data-[tone=muted]:leading-prism-normal",
        "success": "data-[tone=success]:text-prism-success-fg data-[tone=success]:leading-prism-normal",
        "warning": "data-[tone=warning]:text-prism-warning-fg data-[tone=warning]:leading-prism-normal",
        "danger": "data-[tone=danger]:text-prism-danger-fg data-[tone=danger]:leading-prism-normal"
      },
      "weight": {
        "regular": "data-[weight=regular]:font-prism-regular",
        "medium": "data-[weight=medium]:font-prism-medium",
        "semibold": "data-[weight=semibold]:font-prism-semibold",
        "bold": "data-[weight=bold]:font-prism-bold"
      },
      "truncate": {
        "true": "data-[truncate=true]:overflow-hidden data-[truncate=true]:[text-overflow:ellipsis] data-[truncate=true]:whitespace-nowrap"
      }
    }
  }
});

export const Text = forwardRef<HTMLElement, TextProps>(
  (
    { as = "p", size = "md", tone = "body", weight = "regular", truncate = false, className, ...props },
    ref,
  ) => {
    const Tag = as as ElementType;
    const variants = { size, tone, weight, truncate };
    return (
      <Tag
        {...props}
        ref={ref}
        data-slot="text"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      />
    );
  },
);

Text.displayName = "Text";
