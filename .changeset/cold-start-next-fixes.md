---
"@defied/prism-cli": patch
"@defied/prism-core": patch
---

Fixes from a cold start in a fresh `create-next-app` (Next 16, React 19, Tailwind 4, eslint-config-next).

- **Generated React components pass the React Hooks lint rules** that Next's default ESLint setup runs (eslint-plugin-react-hooks 7, including the React Compiler rules `refs`, `immutability` and `set-state-in-effect`, and `exhaustive-deps`). Before, `npx eslint .` reported errors in Combobox, CommandPalette, DataTable, Dialog, Drawer, DropdownMenu, Header, Popover, Sidebar, Tabs and Tooltip. The components no longer read or write refs during render: callbacks read by effects are kept in refs updated after commit, the dialog's zoom origin is captured in a layout effect, and values derived from props are adjusted during render instead of in an effect. Behavior is unchanged. A CLI test now generates every React component in every CSS target and lints it with these rules.
- **DataTable columns can come from a Server Component.** A column's `accessor` can now be a row property name (`accessor: "role"`, typed `keyof Row & string`) as well as a function, in React and Vue. Sorting, `cell`, `compare` and the Vue `#cell-<id>` slot get the property's value. Function accessors keep working. `cell` and `compare` are still functions, so columns that use them must be defined in a client component.
- **`prism init` puts components next to your code.** The default components directory is `src/components/ui` when the project has a `src/` directory and `components/ui` when it doesn't (create-next-app's default layout). Before, it always used `src/components/ui`, creating a `src/` folder in projects without one. The "same setup without questions" command printed after an interactive init leaves out `--components-path` only when the path is the project's default.
