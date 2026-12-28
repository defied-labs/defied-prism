---
"@defied/prism-cli": patch
---

**`prism sync --style` removes the stylesheets of the styling you switch away from.** Switching from `css-modules` to `css` left `Button.module.css` next to the new `Button.css`, and switching to `tailwind` left either one behind. Sync now deletes the stylesheets the previous styling generated for each component it regenerates, and lists them. Stylesheets you edited are deleted too, as sync already overwrites edited components. Your own stylesheets stay.

**`prism.json` switches to the new styling once every component has synced.** It used to switch first, so after a failure a rerun couldn't tell which styling to clean up. Now, if a component fails, `prism.json` keeps the previous styling and sync tells you to run the same command again, which finishes the switch and the cleanup.
