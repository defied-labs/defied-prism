"use client";

import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  type ChangeEvent,
  type TextareaHTMLAttributes,
} from "react";
import { useComposedRefs, useFieldControlProps } from "@defied/prism-react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export interface TextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "aria-invalid"> {
  "aria-invalid"?: boolean | "true" | "false";
  variant?: "outlined" | "filled";
  size?: "sm" | "md" | "lg";
  resize?: "none" | "vertical" | "both";
  fullWidth?: boolean;
  /** Grow (and shrink) the height with the content. */
  autoResize?: boolean;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "block box-border [min-width:0] text-prism-fg font-prism-sans font-prism-regular leading-prism-normal border border-solid border-prism-border-strong [transition:border-color_var(--prism-duration-fast)_var(--prism-easing-standard)] placeholder:text-prism-muted-fg enabled:not-aria-disabled:hover:border-prism-fg focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:0] aria-invalid:border-prism-danger-solid disabled:opacity-(--prism-opacity-disabled) disabled:cursor-not-allowed",
    "variants": {
      "variant": {
        "outlined": "data-[variant=outlined]:bg-prism-bg",
        "filled": "data-[variant=filled]:bg-prism-muted"
      },
      "size": {
        "sm": "data-[size=sm]:min-h-[4rem] data-[size=sm]:px-prism-2 data-[size=sm]:py-prism-1 data-[size=sm]:text-prism-sm data-[size=sm]:rounded-prism-md",
        "md": "data-[size=md]:min-h-[5rem] data-[size=md]:px-prism-3 data-[size=md]:py-prism-2 data-[size=md]:text-prism-sm data-[size=md]:rounded-prism-md",
        "lg": "data-[size=lg]:min-h-[6rem] data-[size=lg]:px-prism-4 data-[size=lg]:py-prism-3 data-[size=lg]:text-prism-md data-[size=lg]:rounded-prism-lg"
      },
      "resize": {
        "none": "data-[resize=none]:[resize:none]",
        "vertical": "data-[resize=vertical]:[resize:vertical]",
        "both": "data-[resize=both]:[resize:both]"
      },
      "fullWidth": {
        "true": "data-[full-width=true]:w-full"
      }
    }
  }
});

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function fitContent(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      variant = "outlined",
      size = "md",
      resize = "vertical",
      fullWidth = false,
      autoResize = false,
      className,
      style,
      onChange,
      ...ownProps
    },
    forwardedRef,
  ) => {
    const props = useFieldControlProps(ownProps);
    const innerRef = useRef<HTMLTextAreaElement>(null);
    const ref = useComposedRefs(forwardedRef, innerRef);
    const variants = { variant, size, resize, fullWidth };

    // Controlled value changes (and the first render) resize too
    useIsomorphicLayoutEffect(() => {
      if (autoResize && innerRef.current) fitContent(innerRef.current);
    }, [autoResize, props.value]);

    return (
      <textarea
        {...props}
        ref={ref}
        style={autoResize ? { overflow: "hidden", ...style } : style}
        data-slot="textarea"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => {
          onChange?.(event);
          if (autoResize) fitContent(event.currentTarget);
        }}
      />
    );
  },
);

Textarea.displayName = "Textarea";
