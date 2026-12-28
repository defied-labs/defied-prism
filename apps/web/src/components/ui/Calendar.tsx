"use client";

import {
  forwardRef,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
} from "react";
import { useControllableState, useHydrated } from "@defied/prism-react";
import { slotClass, variantData, type StyleSlots } from "@defied/prism-core";
import { IconButton } from "./IconButton";
import {
  addMonths,
  clampDate,
  formatDay,
  formatFullDate,
  formatMonthYear,
  isMonthOutOfRange,
  isSameDay,
  isSameMonth,
  isUnavailable,
  keyboardDate,
  monthGrid,
  parseISO,
  startOfMonth,
  toISO,
  today as todayDate,
  weekdayNames,
  type CalendarDate,
  type Weekday,
} from "@defied/prism-core/components/calendar";
import { tailwindSlots } from "@defied/prism-core/tailwind";

export interface CalendarProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "defaultValue" | "onChange" | "role"> {
  /** Selected date as "YYYY-MM-DD" (controlled); `null` = none. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  /** Any date in the displayed month, "YYYY-MM-DD" (controlled). */
  month?: string;
  defaultMonth?: string;
  onMonthChange?: (month: string) => void;
  /** Earliest selectable date, "YYYY-MM-DD". */
  min?: string;
  /** Latest selectable date, "YYYY-MM-DD". */
  max?: string;
  /** Dates that can be focused but not selected. */
  isDateDisabled?: (date: string) => boolean;
  /** BCP 47 locale for month and weekday names. */
  locale?: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekStartsOn?: Weekday;
  /** Overrides today's date ("YYYY-MM-DD"), e.g. for tests or another time zone. */
  today?: string;
  previousMonthLabel?: string;
  nextMonthLabel?: string;
  size?: "sm" | "md";
  /** Edge the days float in from; month navigation slides them in from the side instead. */
  enterFrom?: "bottom" | "top" | "left" | "right";
  disabled?: boolean;
}

// Filled in by `prism add` from the component's recipe.
const slots: StyleSlots = tailwindSlots({
  "root": {
    "base": "inline-flex flex-col gap-prism-2 font-prism-sans text-prism-fg aria-disabled:opacity-(--prism-opacity-disabled)",
    "variants": {
      "enterFrom": {
        "bottom": "data-[enter-from=bottom]:[--prism-float-x:0] data-[enter-from=bottom]:[--prism-float-y:0.5rem]",
        "top": "data-[enter-from=top]:[--prism-float-x:0] data-[enter-from=top]:[--prism-float-y:-0.5rem]",
        "left": "data-[enter-from=left]:[--prism-float-x:-0.75rem] data-[enter-from=left]:[--prism-float-y:0]",
        "right": "data-[enter-from=right]:[--prism-float-x:0.75rem] data-[enter-from=right]:[--prism-float-y:0]"
      }
    }
  },
  "header": {
    "base": "flex items-center justify-between gap-prism-2",
    "variants": {}
  },
  "heading": {
    "base": "text-prism-sm font-prism-semibold leading-prism-tight",
    "variants": {}
  },
  "navButton": {
    "base": "shrink-0",
    "variants": {}
  },
  "grid": {
    "base": "[border-collapse:collapse]",
    "variants": {}
  },
  "weekday": {
    "base": "text-prism-xs font-prism-medium text-prism-muted-fg text-center",
    "variants": {}
  },
  "cell": {
    "base": "relative text-center rounded-prism-md cursor-pointer [animation:prism-float-in_var(--prism-duration-slow)_var(--prism-easing-emphasized)_calc(min(var(--prism-day-index,_0),_24)_*_var(--prism-duration-fast)_/_12)_both] not-aria-disabled:hover:bg-prism-ghost-hover focus-visible:[outline:var(--prism-focus-ring-width)_solid_var(--prism-color-ring)] focus-visible:[outline-offset:var(--prism-focus-ring-offset)] aria-selected:bg-prism-primary aria-selected:text-prism-primary-fg aria-disabled:opacity-(--prism-opacity-disabled) aria-disabled:cursor-not-allowed aria-disabled:[text-decoration:line-through] [&_[data-part=today]]:absolute [&_[data-part=today]]:[inset-inline:0] [&_[data-part=today]]:bottom-[2px] [&_[data-part=today]]:[margin-inline:auto] [&_[data-part=today]]:w-[4px] [&_[data-part=today]]:h-[4px] [&_[data-part=today]]:rounded-prism-full [&_[data-part=today]]:[background:currentColor]",
    "variants": {
      "size": {
        "sm": "data-[size=sm]:w-(--prism-control-sm) data-[size=sm]:h-(--prism-control-sm) data-[size=sm]:text-prism-xs",
        "md": "data-[size=md]:w-(--prism-control-md) data-[size=md]:h-(--prism-control-md) data-[size=md]:text-prism-sm"
      }
    }
  }
});

const parse = (value: string | null | undefined) => (value ? parseISO(value) : null);

/** Weeks shown while the month isn't known yet (most months span five). */
const PENDING_WEEKS = Array.from({ length: 5 }, (_, week) => Array.from({ length: 7 }, (_, day) => `${week}-${day}`));

export const Calendar = forwardRef<HTMLDivElement, CalendarProps>(
  (
    {
      value: valueProp,
      defaultValue = null,
      onValueChange,
      month: monthProp,
      defaultMonth,
      onMonthChange,
      min: minProp,
      max: maxProp,
      isDateDisabled,
      locale = "en-US",
      weekStartsOn = 0,
      today: todayProp,
      previousMonthLabel = "Previous month",
      nextMonthLabel = "Next month",
      size = "md",
      enterFrom = "bottom",
      disabled = false,
      className,
      ...props
    },
    ref,
  ) => {
    const variants = { size, enterFrom };
    const headingId = useId();
    const [valueISO, setValueISO] = useControllableState<string | null>({
      value: valueProp,
      defaultValue,
      onChange: (next) => {
        if (next) onValueChange?.(next);
      },
    });
    const value = parse(valueISO);
    // The server can't know the visitor's date (nor can a page built yesterday),
    // so without a `today` prop it is unknown until hydration is done
    const hydrated = useHydrated();
    const now = useMemo(() => parse(todayProp) ?? (hydrated ? todayDate() : null), [todayProp, hydrated]);
    const constraints = {
      min: parse(minProp),
      max: parse(maxProp),
      isDateDisabled: isDateDisabled && ((d: CalendarDate) => isDateDisabled(toISO(d))),
    };

    const start = value ?? parse(defaultMonth) ?? now;
    // Where the calendar starts, fixed once known; null while that depends on today
    const [initial, setInitial] = useState(start && clampDate(start, constraints));
    if (!initial && start) setInitial(clampDate(start, constraints));
    const [monthISO, setMonthISO] = useControllableState<string | null>({
      value: monthProp,
      defaultValue: null,
      onChange: (next) => {
        if (next) onMonthChange?.(next);
      },
    });
    const shownDate = parse(monthISO) ?? initial;
    const month = shownDate && startOfMonth(shownDate);
    const monthKey = month ? toISO(month) : "";

    // Which way the last month change went: later months float in from the
    // right, earlier ones from the left; the first render uses `enterFrom`
    const [shown, setShown] = useState({ key: monthKey, step: 0 });
    if (shown.key !== monthKey) {
      setShown({ key: monthKey, step: shown.key === "" ? 0 : monthKey > shown.key ? 1 : -1 });
    }

    // The roving tab stop: kept inside the displayed month
    const [focusedState, setFocused] = useState<CalendarDate | null>(initial);
    const inMonth = (date: CalendarDate | null) => (date && month && isSameMonth(date, month) ? date : null);
    const fallback = inMonth(value) ?? inMonth(now) ?? month;
    const focused = inMonth(focusedState) ?? (fallback && clampDate(fallback, constraints));

    const shouldFocus = useRef(false);
    const gridRef = useRef<HTMLTableElement>(null);
    useEffect(() => {
      if (!shouldFocus.current) return;
      shouldFocus.current = false;
      gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    });

    const moveFocus = (date: CalendarDate) => {
      setFocused(date);
      if (!inMonth(date)) setMonthISO(toISO(startOfMonth(date)));
      shouldFocus.current = true;
    };

    const select = (date: CalendarDate) => {
      if (disabled || isUnavailable(date, constraints)) return;
      setFocused(date);
      setValueISO(toISO(date));
    };

    const goMonth = (delta: number) => {
      if (!month || !focused) return;
      const next = addMonths(month, delta);
      setMonthISO(toISO(next));
      setFocused(clampDate(addMonths(focused, delta), constraints));
    };

    const weekdays = weekdayNames(locale, weekStartsOn);
    const prevDisabled = disabled || !month || isMonthOutOfRange(addMonths(month, -1), constraints);
    const nextDisabled = disabled || !month || isMonthOutOfRange(addMonths(month, 1), constraints);

    const onGridKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
      if (disabled || !focused) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(focused);
        return;
      }
      const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
      const next = keyboardDate(event.key, focused, { ...constraints, weekStartsOn, shiftKey: event.shiftKey, rtl });
      if (!next) return;
      event.preventDefault();
      moveFocus(next);
    };

    const navClass = slotClass(slots, "navButton", variants);

    return (
      // biome-ignore lint/a11y/useSemanticElements: groups the calendar widget (heading, nav, grid); <fieldset> is for form-control groups
      <div
        {...props}
        ref={ref}
        role="group"
        aria-labelledby={props["aria-label"] ? props["aria-labelledby"] : (props["aria-labelledby"] ?? headingId)}
        aria-disabled={disabled || undefined}
        data-slot="calendar"
        {...variantData(variants)}
        className={slotClass(slots, "root", variants, className)}
      >
        <div data-slot="calendar-header" {...variantData(variants)} className={slotClass(slots, "header", variants)}>
          <IconButton
            variant="ghost"
            size={size}
            aria-label={previousMonthLabel}
            disabled={prevDisabled}
            data-slot="calendar-nav-button"
            {...variantData(variants)}
            className={navClass}
            onClick={() => goMonth(-1)}
          >
            ‹
          </IconButton>
          <h2
            id={headingId}
            aria-live="polite"
            data-slot="calendar-heading"
            {...variantData(variants)}
            className={slotClass(slots, "heading", variants)}
          >
            {month ? formatMonthYear(month, locale) : "\u00a0"}
          </h2>
          <IconButton
            variant="ghost"
            size={size}
            aria-label={nextMonthLabel}
            disabled={nextDisabled}
            data-slot="calendar-nav-button"
            {...variantData(variants)}
            className={navClass}
            onClick={() => goMonth(1)}
          >
            ›
          </IconButton>
        </div>
        <table
          ref={gridRef}
          // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: APG date picker grid: a table with role="grid", keyboard handled on the grid
          role="grid"
          aria-labelledby={headingId}
          aria-busy={!month || undefined}
          data-slot="calendar-grid"
          {...variantData(variants)}
          className={slotClass(slots, "grid", variants)}
          onKeyDown={onGridKeyDown}
        >
          <thead>
            <tr>
              {weekdays.map((w) => (
                <th
                  key={w.long}
                  scope="col"
                  abbr={w.long}
                  data-slot="calendar-weekday"
                  {...variantData(variants)}
                  className={slotClass(slots, "weekday", variants)}
                >
                  {w.short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            key={monthKey}
            style={
              shown.step
                ? ({ "--prism-float-x": `${shown.step * 0.75}rem`, "--prism-float-y": "0" } as CSSProperties)
                : undefined
            }
          >
            {!month &&
              PENDING_WEEKS.map((week) => (
                <tr key={week[0]}>
                  {week.map((key) => (
                    // Holds the space, so nothing moves when the month appears
                    // biome-ignore lint/a11y/useFocusableInteractive: placeholder cells are deliberately not focusable (no date to pick)
                    <td
                      key={key}
                      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: APG grid: placeholder cells keep the grid rectangular
                      role="gridcell"
                      {...variantData(variants)}
                      className={slotClass(slots, "cell", variants)}
                      style={{ visibility: "hidden" }}
                    >
                      {"\u00a0"}
                    </td>
                  ))}
                </tr>
              ))}
            {(month ? monthGrid(month, weekStartsOn) : []).map((week, row) => (
              <tr key={week[0] ? toISO(week[0]) : row}>
                {week.map((date) => {
                  const iso = toISO(date);
                  if (!inMonth(date)) {
                    // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: APG grid: outside-month placeholder cells keep the grid rectangular
                    // biome-ignore lint/a11y/useFocusableInteractive: placeholder cells are deliberately not focusable (no date to pick)
                    return <td key={iso} role="gridcell" />;
                  }
                  const isToday = isSameDay(date, now);
                  const unavailable = isUnavailable(date, constraints);
                  return (
                    // biome-ignore lint/a11y/useKeyWithClickEvents: the grid's onKeyDown handles arrows/Enter/Space for the focused cell
                    <td
                      key={iso}
                      // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: APG date picker grid: day cells are gridcells with a roving tabindex
                      role="gridcell"
                      tabIndex={!disabled && isSameDay(date, focused) ? 0 : -1}
                      aria-label={formatFullDate(date, locale)}
                      aria-selected={isSameDay(date, value)}
                      aria-current={isToday ? "date" : undefined}
                      aria-disabled={disabled || unavailable || undefined}
                      data-date={iso}
                      style={{ "--prism-day-index": date.day - 1 } as CSSProperties}
                      data-slot="calendar-cell"
                      {...variantData(variants)}
                      className={slotClass(slots, "cell", variants)}
                      onFocus={() => setFocused(date)}
                      onClick={() => select(date)}
                    >
                      {formatDay(date, locale)}
                      {isToday && <span data-part="today" aria-hidden="true" />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
);

Calendar.displayName = "Calendar";
