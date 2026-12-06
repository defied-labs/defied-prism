---
"@defied/prism-core": patch
---

[*] Mobile Sidebar panel (below `collapseBelow`) spans the full viewport height again: the open/closed states reset the desktop column's `align-self: flex-start`, which shrank the fixed panel to its content. Desktop layout is unchanged.
