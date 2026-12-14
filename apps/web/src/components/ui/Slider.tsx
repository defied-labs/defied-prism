"use client";

import {
  forwardRef,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  useControllableState,
  useField,
  useFieldControlProps,
} from "@defied/prism-react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import {
  clamp,
  fractionToValue,
  keyboardValue,
  pointerFraction,
  snapToStep,
  valueToPercent,
} from "@defied/prism-core/components/slider";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export interface SliderProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "defaultValue" | "onChange" | "aria-invalid" | "role"
  > {
  /** Current value (controlled). */
  value?: number;
  /** Initial value (uncontrolled); defaults to `min`. */
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** Called with the final value when a drag ends or a key changes it. */
  onValueCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** PageUp/PageDown amount; defaults to 10 steps. */
  largeStep?: number;
  orientation?: "horizontal" | "vertical";
  size?: "sm" | "md";
  disabled?: boolean;
  /** Submits the value under this name through a hidden input. */
  name?: string;
  /** Human-readable value for assistive tech, e.g. `(v) => \`${v}%\``. */
  getValueText?: (value: number) => string;
  "aria-invalid"?: boolean | "true" | "false";
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "relative flex items-center justify-center box-border shrink-0 [touch-action:none] select-none cursor-pointer focus-visible:[outline:none] focus-visible:[&_[data-part=thumb]]:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[&_[data-part=thumb]]:[outline-offset:var(--prism-focus-ring-offset)] aria-disabled:opacity-(--prism-opacity-disabled) aria-disabled:cursor-not-allowed not-aria-disabled:hover:[&_[data-part=thumb]]:[scale:1.15] data-dragging:[&_[data-part=thumb]]:[box-shadow:var(--prism-shadow-sm),_0_0_0_0.25rem_color-mix(in_srgb,_var(--prism-color-ring)_30%,_transparent)] [&_[data-part=thumb]]:absolute [&_[data-part=thumb]]:box-border [&_[data-part=thumb]]:w-(--prism-slider-thumb) [&_[data-part=thumb]]:h-(--prism-slider-thumb) [&_[data-part=thumb]]:rounded-prism-full [&_[data-part=thumb]]:border-2 [&_[data-part=thumb]]:border-solid [&_[data-part=thumb]]:border-prism-primary [&_[data-part=thumb]]:bg-prism-bg [&_[data-part=thumb]]:shadow-prism-sm [&_[data-part=thumb]]:pointer-events-none [&_[data-part=thumb]]:[transition:scale_var(--prism-duration-fast)_var(--prism-easing-standard),_box-shadow_var(--prism-duration-fast)_var(--prism-easing-standard)]",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:flex-row data-[orientation=horizontal]:w-full data-[orientation=horizontal]:min-w-[8rem] data-[orientation=horizontal]:h-(--prism-slider-thumb) data-[orientation=horizontal]:[padding-block:calc((var(--prism-slider-thumb)_-_var(--prism-slider-track))_/_2)] data-[orientation=horizontal]:[padding-inline:0] data-[orientation=horizontal]:[&_[data-part=thumb]]:[left:calc(var(--prism-slider-fraction,_0)_*_(100%_-_var(--prism-slider-thumb)))] data-[orientation=horizontal]:[&_[data-part=thumb]]:[top:0]",
        "vertical": "data-[orientation=vertical]:flex-col data-[orientation=vertical]:w-(--prism-slider-thumb) data-[orientation=vertical]:[min-width:0] data-[orientation=vertical]:h-[8rem] data-[orientation=vertical]:[padding-inline:calc((var(--prism-slider-thumb)_-_var(--prism-slider-track))_/_2)] data-[orientation=vertical]:[padding-block:0] data-[orientation=vertical]:[&_[data-part=thumb]]:[top:calc((1_-_var(--prism-slider-fraction,_0))_*_(100%_-_var(--prism-slider-thumb)))] data-[orientation=vertical]:[&_[data-part=thumb]]:[left:0]"
      },
      "size": {
        "sm": "data-[size=sm]:[--prism-slider-thumb:1rem] data-[size=sm]:[--prism-slider-track:0.25rem]",
        "md": "data-[size=md]:[--prism-slider-thumb:1.25rem] data-[size=md]:[--prism-slider-track:0.375rem]"
      }
    }
  },
  "track": {
    "base": "relative grow [align-self:stretch] overflow-hidden rounded-prism-full bg-prism-muted",
    "variants": {}
  },
  "range": {
    "base": "absolute bg-prism-primary",
    "variants": {
      "orientation": {
        "horizontal": "data-[orientation=horizontal]:[top:0] data-[orientation=horizontal]:[bottom:0] data-[orientation=horizontal]:[left:0] data-[orientation=horizontal]:[width:calc(var(--prism-slider-fraction,_0)_*_100%)] data-[orientation=horizontal]:[height:auto]",
        "vertical": "data-[orientation=vertical]:[left:0] data-[orientation=vertical]:[right:0] data-[orientation=vertical]:[bottom:0] data-[orientation=vertical]:[height:calc(var(--prism-slider-fraction,_0)_*_100%)] data-[orientation=vertical]:[width:auto]"
      }
    }
  }
});

export const Slider = forwardRef<HTMLDivElement, SliderProps>(
  (
    {
      value: valueProp,
      defaultValue,
      onValueChange,
      onValueCommit,
      min = 0,
      max = 100,
      step = 1,
      largeStep,
      orientation = "horizontal",
      size = "md",
      disabled: disabledProp,
      name,
      getValueText,
      className,
      style,
      onKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      ...ownProps
    },
    ref,
  ) => {
    const field = useField();
    const { disabled = false, ...props } = useFieldControlProps<
      typeof ownProps & { disabled?: boolean; required?: boolean }
    >({ ...ownProps, disabled: disabledProp });
    // aria-required isn't supported on role="slider"; a Field's required is dropped
    delete props.required;
    const range = { min, max, step };
    const [rawValue, setValue] = useControllableState({
      value: valueProp,
      defaultValue: defaultValue ?? min,
      onChange: onValueChange,
    });
    const value = clamp(rawValue, min, max);
    const trackRef = useRef<HTMLSpanElement>(null);
    const dragging = useRef(false);
    // Mirrors `dragging` for the data-dragging attribute (the ref avoids stale handlers)
    const [isDragging, setIsDragging] = useState(false);
    const variants = { orientation, size };
    const fraction = valueToPercent(value, min, max) / 100;

    const labelledBy =
      props["aria-labelledby"] ??
      (field && !props["aria-label"] ? field.labelId : undefined);

    const valueAt = (event: PointerEvent<HTMLDivElement>) => {
      const rect = (trackRef.current ?? event.currentTarget).getBoundingClientRect();
      return fractionToValue(
        pointerFraction({ x: event.clientX, y: event.clientY }, rect, orientation),
        range,
      );
    };

    return (
      <div
        {...props}
        ref={ref}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-labelledby={labelledBy}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={getValueText?.(value)}
        aria-orientation={orientation}
        aria-disabled={disabled || undefined}
        data-slot="slider"
        data-dragging={isDragging || undefined}
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
        style={{ ...style, "--prism-slider-fraction": fraction } as CSSProperties}
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          onKeyDown?.(event);
          if (disabled || event.defaultPrevented) return;
          const next = keyboardValue(event.key, value, { ...range, largeStep });
          if (next === null) return;
          event.preventDefault();
          setValue(next);
          if (next !== value) onValueCommit?.(next);
        }}
        onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
          onPointerDown?.(event);
          if (disabled || event.defaultPrevented || event.button !== 0) return;
          event.preventDefault(); // no text selection; focus explicitly instead
          event.currentTarget.focus();
          // Capture so the drag continues outside the track
          event.currentTarget.setPointerCapture?.(event.pointerId);
          dragging.current = true;
          setIsDragging(true);
          setValue(valueAt(event));
        }}
        onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
          onPointerMove?.(event);
          if (dragging.current) setValue(valueAt(event));
        }}
        onPointerUp={(event: PointerEvent<HTMLDivElement>) => {
          onPointerUp?.(event);
          if (!dragging.current) return;
          dragging.current = false;
          setIsDragging(false);
          event.currentTarget.releasePointerCapture?.(event.pointerId);
          onValueCommit?.(valueAt(event));
        }}
        onPointerCancel={(event: PointerEvent<HTMLDivElement>) => {
          onPointerCancel?.(event);
          dragging.current = false;
          setIsDragging(false);
        }}
      >
        <span
          ref={trackRef}
          data-slot="slider-track"
          {...variantData(variants)}
          className={slotClass(slots, "track", variants)}
        >
          <span
            data-slot="slider-range"
            {...variantData(variants)}
            className={slotClass(slots, "range", variants)}
          />
        </span>
        <span data-part="thumb" aria-hidden="true" />
        {name && <input type="hidden" name={name} value={snapToStep(value, range)} disabled={disabled} />}
      </div>
    );
  },
);

Slider.displayName = "Slider";
