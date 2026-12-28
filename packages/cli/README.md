# @defied/prism-cli

Add accessible React and Vue components to your project as source code you own. Each component is generated from one design-token recipe into **Tailwind CSS**, **CSS Modules** or **plain CSS**, and every framework target passes the same contract tests.

## Quick start

```sh
# 1. Create prism.json (React is the default)
npx @defied/prism-cli init                    # or: init --framework vue

# 2. Install the runtime the generated components import
npm install @defied/prism-tokens @defied/prism-core @defied/prism-react   # or @defied/prism-vue

# 3. Add components
npx prism add button
npx prism add dialog
```

Load the design tokens once, in your global stylesheet:

```css
@import "tailwindcss";                        /* Tailwind styling only */
@import "@defied/prism-tokens/tokens.css";
@import "@defied/prism-tokens/tailwind.css";  /* Tailwind styling only, after tailwindcss */
```

Components are written to `src/components/ui` by default, or `components/ui` when the project has no `src/` directory (as in a default `create-next-app`). Edit them freely; they are yours.

## React Native (experimental)

```sh
npx @defied/prism-cli init --framework react-native   # detected when package.json has react-native
npm install @defied/prism-tokens @defied/prism-react-native @defied/prism-react @defied/prism-core
npx prism add switch button
```

Wrap your app root in `<PrismProvider theme="light">` from `@defied/prism-react-native`. It brings the tokens; there is no stylesheet and no `--style`. Each component carries its compiled recipe, which the runtime resolves per theme, size and state.

`add` installs a component only when its recipe is fully portable and it has a React Native template: Switch and Button so far. Every component the command would write, dependencies included, is checked before anything is written. For a component whose recipe isn't portable, the refusal lists the declarations that have no native equivalent yet. `prism theme` is web only.

## Commands

| Command | What it does |
| --- | --- |
| `prism init [--framework react\|vue\|react-native]` | Creates `prism.json` for the project. |
| `prism add <component> [--style tailwind\|css-modules\|css]` | Generates a component, plus any Prism components it depends on. `--style` is web only. |
| `prism sync [--style ...]` | Regenerates every installed component, for example after upgrading the CLI or switching styling. Overwrites local edits. Switching styling also deletes the stylesheets generated for the previous one, and lists them. |
| `prism theme --primary <color> [--dark-primary <color>] [--out <file>]` | Generates a CSS file that re-themes Prism from your brand colours (hex, `rgb()` or `oklch()`). Default output: `src/prism-theme.css`. |

`add` and `sync` also take `--registry <path|url>` to install from a registry other than the one bundled with the CLI.

## Components

Alert, Avatar, Badge, Box, Breadcrumb, Button, Calendar, Card, Checkbox, Code, Combobox, Command Palette, Container, Data Table, Dialog, Divider, Drawer, Dropdown Menu, Empty State, Field, Form, Grid, Heading, Icon Button, Inline, Input, Label, Link, Pagination, Popover, Progress, Radio Group, Select, Skeleton, Slider, Spinner, Stack, Surface, Switch, Table, Tabs, Text, Textarea, Toast, Tooltip and Visually Hidden, for both React (18+) and Vue (3.4+).

## Requirements

Node.js 20 or later.

## License

MIT
