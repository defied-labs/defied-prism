---
"@defied/prism-core": minor
"@defied/prism-style-engine": minor
---

Sidebar component (React + Vue):

- `SidebarLayout`, `Sidebar` and `SidebarInset` form an app shell; a `SidebarTrigger` anywhere inside the layout toggles it.
- On desktop, `collapsible="rail"` (default) shrinks it to icons with tooltips, `offcanvas` slides it fully away, `none` keeps it expanded. `side="right"` moves it to the other edge.
- Below `collapseBelow` (default 768px) it becomes a modal panel: scroll lock, focus trap, Escape or an outside click closes it, and so does following a link.
- Groups with labels, nested disclosure submenus, active links, icons and badges.
- Recipes gain a `_collapsed` state (`[data-state="collapsed"]`).
