"use client";

import {
  forwardRef,
  type ButtonHTMLAttributes,
  type MouseEvent,
} from "react";
import { useControllableState, useFieldControlProps } from "@defied/prism-react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export interface SwitchProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    "value" | "defaultChecked" | "aria-invalid" | "role"
  > {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  size?: "sm" | "md";
  /** Submits `value` under this name when on (nothing when off, like a checkbox). */
  name?: string;
  value?: string;
  required?: boolean;
  "aria-invalid"?: boolean | "true" | "false";
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "prism-switch inline-flex items-center gap-prism-2 p-0 border-0 rounded-prism-full bg-transparent text-prism-fg font-prism-sans font-prism-regular leading-prism-tight focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:var(--prism-focus-ring-offset)] disabled:opacity-(--prism-opacity-disabled) disabled:cursor-not-allowed cursor-pointer",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:text-prism-sm",
        "md": "data-[size=md]:text-prism-md"
      }
    }
  },
  "track": {
    "base": "[.prism-switch:is(:checked,[aria-checked='true'])_&:not(:where(.prism-switch:is(:checked,[aria-checked='true'])_.prism-switch:not(:is(:checked,[aria-checked='true']))_&))]:bg-prism-primary relative inline-flex items-center shrink-0 box-border p-[2px] rounded-prism-full bg-prism-border-strong [transition:background-color_var(--prism-duration-fast)_var(--prism-easing-standard)]",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:w-[2rem] data-[size=sm]:h-[1.125rem]",
        "md": "data-[size=md]:w-[2.75rem] data-[size=md]:h-[1.5rem]"
      }
    }
  },
  "thumb": {
    "base": "block rounded-prism-full bg-prism-bg shadow-prism-sm [transition:transform_var(--prism-duration-fast)_var(--prism-easing-standard)]",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:w-[0.875rem] data-[size=sm]:h-[0.875rem] [.prism-switch[data-size='sm']:is(:checked,[aria-checked='true'])_&:not(:where(.prism-switch[data-size='sm']:is(:checked,[aria-checked='true'])_.prism-switch:not([data-size='sm']:is(:checked,[aria-checked='true']))_&))]:[transform:translateX(0.875rem)]",
        "md": "data-[size=md]:w-[1.25rem] data-[size=md]:h-[1.25rem] [.prism-switch[data-size='md']:is(:checked,[aria-checked='true'])_&:not(:where(.prism-switch[data-size='md']:is(:checked,[aria-checked='true'])_.prism-switch:not([data-size='md']:is(:checked,[aria-checked='true']))_&))]:[transform:translateX(1.25rem)]"
      }
    }
  }
});

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  (
    {
      checked: checkedProp,
      defaultChecked = false,
      onCheckedChange,
      size = "md",
      name,
      value = "on",
      type = "button",
      className,
      children,
      onClick,
      ...ownProps
    },
    ref,
  ) => {
    const { required, ...props } = useFieldControlProps(ownProps);
    const [checked, setChecked] = useControllableState({
      value: checkedProp,
      defaultValue: defaultChecked,
      onChange: onCheckedChange,
    });
    const variants = { size };

    return (
      <button
        {...props}
        ref={ref}
        type={type}
        role="switch"
        aria-checked={checked}
        aria-required={required || undefined}
        data-state={checked ? "checked" : "unchecked"}
        data-slot="switch"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
        onClick={(event: MouseEvent<HTMLButtonElement>) => {
          onClick?.(event);
          if (!event.defaultPrevented) setChecked(!checked);
        }}
      >
        <span
          data-slot="switch-track"
          {...variantData(variants)}
          className={slotClass(slots, "track", variants)}
        >
          <span
            data-slot="switch-thumb"
            {...variantData(variants)}
            className={slotClass(slots, "thumb", variants)}
          />
        </span>
        {children}
        {name && checked && <input type="hidden" name={name} value={value} />}
      </button>
    );
  },
);

Switch.displayName = "Switch";
