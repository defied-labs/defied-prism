"use client";

import { createContext, forwardRef, useContext, type HTMLAttributes } from "react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "flex flex-col items-center text-center [margin-inline:auto] font-prism-sans text-prism-fg",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:gap-prism-2 data-[size=sm]:py-prism-6 data-[size=sm]:px-prism-4",
        "md": "data-[size=md]:gap-prism-3 data-[size=md]:py-prism-12 data-[size=md]:px-prism-6"
      }
    }
  },
  "icon": {
    "base": "inline-flex items-center justify-center rounded-prism-full bg-prism-muted text-prism-muted-fg",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:w-(--prism-control-md) data-[size=sm]:h-(--prism-control-md)",
        "md": "data-[size=md]:w-prism-12 data-[size=md]:h-prism-12"
      }
    }
  },
  "title": {
    "base": "m-0 font-prism-semibold leading-prism-tight",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:text-prism-md",
        "md": "data-[size=md]:text-prism-lg"
      }
    }
  },
  "description": {
    "base": "m-0 max-w-[36rem] text-prism-muted-fg leading-prism-normal",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:text-prism-sm",
        "md": "data-[size=md]:text-prism-md"
      }
    }
  },
  "actions": {
    "base": "flex flex-wrap justify-center gap-prism-2",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:mt-prism-2",
        "md": "data-[size=md]:mt-prism-4"
      }
    }
  }
});

type EmptyStateVariants = { size: "sm" | "md" };
type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

const EmptyStateContext = createContext<{ variants: EmptyStateVariants; headingLevel: HeadingLevel }>({
  variants: { size: "md" },
  headingLevel: 3,
});

export interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  size?: EmptyStateVariants["size"];
  /** Level of the EmptyStateTitle heading; match your page outline. */
  headingLevel?: HeadingLevel;
}

/**
 * `<EmptyState><EmptyStateIcon/><EmptyStateTitle/><EmptyStateDescription/>
 * <EmptyStateActions/></EmptyState>` — for empty lists and searches.
 */
export const EmptyState = forwardRef<HTMLDivElement, EmptyStateProps>(
  ({ size = "md", headingLevel = 3, className, ...props }, ref) => {
    const variants = { size };
    return (
      <EmptyStateContext.Provider value={{ variants, headingLevel }}>
        <div
          {...props}
          ref={ref}
          data-slot="empty-state"
          {...variantData(variants)}
          className={slotClass(slots, "root", variants, className)}
        />
      </EmptyStateContext.Provider>
    );
  },
);
EmptyState.displayName = "EmptyState";

/** Decorative illustration or icon (aria-hidden). */
export const EmptyStateIcon = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { variants } = useContext(EmptyStateContext);
    return (
      <div
        aria-hidden="true"
        {...props}
        ref={ref}
        data-slot="empty-state-icon"
        {...variantData(variants)}
        className={slotClass(slots, "icon", variants, className)}
      />
    );
  },
);
EmptyStateIcon.displayName = "EmptyStateIcon";

export const EmptyStateTitle = forwardRef<HTMLHeadingElement, HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => {
    const { variants, headingLevel } = useContext(EmptyStateContext);
    const Heading = `h${headingLevel}` as const;
    return (
      <Heading
        {...props}
        ref={ref}
        data-slot="empty-state-title"
        {...variantData(variants)}
        className={slotClass(slots, "title", variants, className)}
      />
    );
  },
);
EmptyStateTitle.displayName = "EmptyStateTitle";

export const EmptyStateDescription = forwardRef<
  HTMLParagraphElement,
  HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => {
  const { variants } = useContext(EmptyStateContext);
  return (
    <p
      {...props}
      ref={ref}
      data-slot="empty-state-description"
      {...variantData(variants)}
      className={slotClass(slots, "description", variants, className)}
    />
  );
});
EmptyStateDescription.displayName = "EmptyStateDescription";

export const EmptyStateActions = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => {
    const { variants } = useContext(EmptyStateContext);
    return (
      <div
        {...props}
        ref={ref}
        data-slot="empty-state-actions"
        {...variantData(variants)}
        className={slotClass(slots, "actions", variants, className)}
      />
    );
  },
);
EmptyStateActions.displayName = "EmptyStateActions";
