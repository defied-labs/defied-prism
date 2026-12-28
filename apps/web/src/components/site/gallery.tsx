"use client";

import { reactDemos } from "./react-demos";
import type { DemoName } from "./vue-island";

const ITEMS: { demo: DemoName; title: string; blurb: string }[] = [
  { demo: "button", title: "Button", blurb: "Keeps focus while loading, and ignores clicks until it's done." },
  { demo: "field", title: "Field + Input", blurb: "Label, description and error wired to the Prism form control inside it." },
  { demo: "calendar", title: "Calendar", blurb: "Arrow keys move by day, PageUp and PageDown by month. Takes a min and max." },
  { demo: "select", title: "Select", blurb: "Typeahead, groups, disabled items, and form submission." },
  { demo: "dialog", title: "Dialog", blurb: "Focus trap, scroll lock, Escape, and the page hidden from screen readers." },
  { demo: "toast", title: "Toast", blurb: "Queues, pauses on hover and focus, and is announced to screen readers." },
  { demo: "data-table", title: "Data table", blurb: "Sortable with aria-sort, selectable rows, scrolls when it overflows." },
];

/** The tall and the wide one fill the grid's third column and last row. */
const SPAN: Partial<Record<DemoName, string>> = {
  calendar: "lg:row-span-2",
  "data-table": "sm:col-span-2",
};

export function Gallery() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {ITEMS.map(({ demo, title, blurb }) => {
        const Demo = reactDemos[demo];
        return (
          <li key={demo} className={`flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 ${SPAN[demo] ?? ""}`}>
            <div>
              <h3 className="font-medium">
                <a href={`/docs/components/${demo}`} className="hover:underline">
                  {title}
                </a>
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{blurb}</p>
            </div>
            <div className="grid min-h-32 flex-1 place-items-center overflow-x-auto rounded-lg bg-background p-4">
              <Demo />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
