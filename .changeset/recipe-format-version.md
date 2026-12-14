---
"@defied/prism-core": minor
"@defied/prism-cli": patch
---

**A recipe's `format` is the oldest reader that can compile it.** The CLI reads recipe formats 1 to 2. A recipe with a newer `format` is refused before anything else is checked, with the recipe, its format and the supported range named, and "Update @defied/prism-cli to install it." A `format` that isn't a whole number from 1 up (`0`, `1.5`, `"2"`) is refused as malformed. The unknown-key check stays as a second guard. Compound variants, when they land, will be format 3.

**Recipe JSON Schema.** `@defied/prism-core/recipe.schema.json` (draft 2020-12) describes recipe formats 1 and 2: `name` and `base` required, no unknown top-level keys, `format` 1 or 2. It is generated from the style engine's recipe types and checked against every shipped recipe.
