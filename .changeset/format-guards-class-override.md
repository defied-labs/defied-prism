---
"@defied/prism-core": patch
"@defied/prism-cli": patch
---

**Tailwind: `className` overrides variant styles again.** Since variant classes became `data-[variant=…]:`-prefixed (so they weigh what vanilla CSS's selectors do), a consumer class such as `bg-red-500` or `px-0` no longer replaced what a variant sets: both classes stayed, and the variant's won. `slotClass` now drops a variant's class when a consumer class sets the same property, as it did before. State classes (`hover:`, `disabled:` and the like) are kept, as with any Tailwind class.

**`prism add` refuses recipes it can't fully read.** A recipe with a top-level key or a block key this version doesn't know, such as a construct from a newer recipe format, is refused with the key named, instead of being installed without those styles. Update `@defied/prism-cli` to install it. `add` now also reads and compiles every component it would write, dependencies included, before writing any file, and reports every failure at once.
