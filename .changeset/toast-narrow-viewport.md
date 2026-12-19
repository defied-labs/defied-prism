---
"@defied/prism-cli": patch
---

**Toast fits narrow viewports.** On a 320px-wide screen a toast spanned x = 16–368px: 48px off-screen, with its close button out of reach, and the toaster is fixed so the page couldn't be scrolled to it. Each toast's item is a grid whose implicit column grew to the toast's 22rem, so the toast's `max-width: 100%` resolved against that column instead of the viewport-capped toaster. The item now sets `grid-template-columns: minmax(0, 1fr)`. On a left-to-right page at 320px, a toast spans 16–304px in every position (the `*-center` positions included); at 375px it keeps 16px each side, and on wider screens it is 352px as before. The exit collapse (`grid-template-rows` 1fr → 0fr) is unchanged.

**Vanilla CSS and CSS Modules: the toast is 352px, as in Tailwind.** The toast slot now sets `box-sizing: border-box`. Without a page-wide reset (Prism ships none, and Tailwind's preflight provides one) its padding and border were added to the 22rem: 386px wide on desktop, and still off-screen at 320px even with the column fix. If you relied on the 386px width, set `width` on the toast yourself.

Run `prism sync` to regenerate an installed Toast with these changes.
