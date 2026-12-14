import { forwardRef, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "inline-flex items-center justify-center",
    "variants": {}
  },
  "indicator": {
    "base": "inline-block shrink-0 rounded-prism-full border-2 border-solid [border-color:currentColor_transparent_currentColor_currentColor] [animation:prism-spin_0.7s_linear_infinite]",
    "variants": {
      "size": {
        "xs": "data-[size=xs]:w-[0.75rem] data-[size=xs]:h-[0.75rem]",
        "sm": "data-[size=sm]:w-[1rem] data-[size=sm]:h-[1rem]",
        "md": "data-[size=md]:w-[1.5rem] data-[size=md]:h-[1.5rem]",
        "lg": "data-[size=lg]:w-[2rem] data-[size=lg]:h-[2rem]"
      }
    }
  },
  "label": {
    "base": "absolute w-[1px] h-[1px] p-0 m-[-1px] overflow-hidden [clip:rect(0,_0,_0,_0)] whitespace-nowrap border-0",
    "variants": {}
  }
});

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: "xs" | "sm" | "md" | "lg";
  /** Announced text (visually hidden). */
  label?: string;
}

/**
 * A polite status region: the visually hidden label is announced when the
 * spinner appears. Its color follows `currentColor`.
 */
export const Spinner = forwardRef<HTMLSpanElement, SpinnerProps>(
  ({ size = "md", label = "Loading", className, ...props }, ref) => {
    const variants = { size };
    return (
      <span
        role="status"
        {...props}
        ref={ref}
        data-slot="spinner"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      >
        <span
          aria-hidden="true"
          data-slot="spinner-indicator"
          {...variantData(variants)}
          className={slotClass(slots, "indicator", variants)}
        />
        <span
          data-slot="spinner-label"
          {...variantData(variants)}
          className={slotClass(slots, "label", variants)}
        >
          {label}
        </span>
      </span>
    );
  },
);
Spinner.displayName = "Spinner";
