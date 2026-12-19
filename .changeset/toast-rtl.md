---
"@defied/prism-cli": patch
---

**Toast works on right-to-left pages.**

- **`top-center` and `bottom-center` stay on screen.** The toaster was centered with `inset-inline-start: 50%` and `translateX(-50%)`. On a right-to-left page the inset becomes `right: 50%`, but the translate still moves left, so the toaster sat off the left edge: at 320px a toast spanned x = -272–16px with its close button out of reach, and at 1280px it sat at 112–464px instead of the middle. The center positions now set `left: 50%` (physical, like the translate), so they are centered in either direction: 16–304px at 320px and 464–816px at 1280px. A margin you set on the Toaster still moves it, as before.
- **Start and end toasts slide in from, and out to, their own edge.** The slide is a physical translate, so on a right-to-left page a `*-start` toast (on the right) slid in from the middle of the screen, and a `*-end` toast likewise. The slide now reverses under a `dir="rtl"` attribute, on the page or any ancestor of the toaster, in development and in production builds alike.

Run `prism sync` to regenerate an installed Toast with these changes.

Recipes can use the new `_rtl` state for the physical values logical properties can't express, such as a translate. It matches `[dir="rtl"]` on the element or an ancestor (`:is([dir="rtl"], [dir="rtl"] *)`; in Tailwind `[&:is([dir=rtl],[dir=rtl]_*)]:`, weighing what the vanilla rule weighs). It deliberately isn't `:dir(rtl)`: production builds targeting browsers before `:dir()` (Vite's defaults) rewrite that as a list of `:lang()`, so it would follow the page's language instead of its direction. In return, it counts a `dir="ltr"` element inside a right-to-left page as right-to-left (any `dir="rtl"` ancestor matches), and it doesn't see `dir="auto"` or a direction set only in CSS. It's web-only for now: native reports it as a web-only state.

An unknown state in a recipe now also says "Update @defied/prism-cli, or use a recipe written for this version", since it may come from a newer recipe rather than a typo.
