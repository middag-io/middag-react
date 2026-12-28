# src/ — Library Source

Source published as `@middag-io/react`.

## Layout

From the lowest layer up. A module imports only from its own layer or from one
below it; `npm run lint:layers` (part of `npm run check`) enforces it, with no
list of exceptions. The order lives in `scripts/check-layers.mjs`. The build
plugin (`build/`) and the ambient types (`@types/`, `vite-env.d.ts`) are not part
of the library that runs, and are outside the check.

| Layer                    | Directory                                               | Contents                                                                                |
| ------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Contracts                | `contracts/`                                            | TypeScript types (PageContract, BlockData, SharedProps, Navigation)                     |
| Support                  | `lib/`, `i18n/`, `base/utils/`, `assets/`               | Utils, translation (with its provider), icon registry, Lottie animations                |
| Engine base              | `engine/` (registries, providers, LazyBlock, slots)     | What any component may use                                                              |
| Theme, hooks and context | `base/theme/`, `base/hooks/`, `base/context/`, `hooks/` | Tokens, CSS themes, appearance; shared hooks; the inspector and editable panel contexts |
| Primitives               | `primitives/reui/`                                      | ReUI primitives (Radix/Base UI), **DO NOT MODIFY**                                      |
| Partials                 | `base/partials/`                                        | Compositions over the primitives (DataTable, ContentDialog, EmptyPlaceholder)           |
| Form                     | `base/form/`                                            | FormField router, form-schema-builder (Zod), the registered field components            |
| Blocks                   | `base/blocks/`                                          | One component per block type (several lazy-loaded)                                      |
| Layouts                  | `base/layout/`                                          | StackLayout, SidebarLayout, DashboardLayout, WizardLayout                               |
| Shells                   | `base/shell/`                                           | AuthShell, BasicShell, ImmersiveShell and their parts                                   |
| Engine assembly          | `engine/` (ContractPage, register-defaults, bootstrap)  | Puts the page together, and so knows every layer                                        |
| Public entry             | `index.ts`                                              | Barrel export: the public API of the library                                            |

## Rules

- `src/` never imports from `mock/`
- Changes to `contracts/` are breaking changes; check the impact first
- Removing an export from `index.ts` is a breaking change
- Imports use the `@/` alias for `src/`
- New components need tests
