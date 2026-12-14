# @defied/prism-core

Framework-agnostic building blocks for [Defied Prism](https://github.com/defied-labs/defied-prism) components: state machines, DOM primitives (focus trapping, dismissal, scroll locking, roving focus, exit animations) and the styling helpers generated components call.

You normally don't use this package directly. Components added with [`@defied/prism-cli`](https://www.npmjs.com/package/@defied/prism-cli) import it, so install it alongside them:

```sh
npm install @defied/prism-core
```

## Recipe schema

Component recipes (`recipe.json`, the styles a registry serves to the CLI) have a JSON Schema at `@defied/prism-core/recipe.schema.json` (draft 2020-12). Validate a custom registry's recipes with it, or map it to `**/recipe.json` in your editor (in VS Code, `json.schemas`). Recipes don't take a `$schema` key: unknown top-level keys are refused.

The schema covers recipe formats 1 and 2. A recipe's `format` is the oldest CLI that can read it: `prism add` refuses a newer format and asks you to update `@defied/prism-cli`.

## License

MIT
