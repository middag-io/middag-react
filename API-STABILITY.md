# API Stability

This document defines what is public and supported in the packages this
repository publishes, from `2.0.0`, so the host plugins that render MIDDAG
pages — `moodle-local_middag` and `wp-plugin-middag` — and any other consumer
can depend on them without guessing.

Three packages here are in the MIDDAG library **version family** and share its
MAJOR with the PHP libraries:

| Package | In the family | Supported from |
|---|---|---|
| `@middag-io/react` | yes | `2.0.0` |
| `@middag-io/react-inertia` | yes, with the version of `@middag-io/react` | `2.0.0` |
| `@middag-io/ui-contracts` | yes | `2.0.0` |
| `@middag-io/ui-contracts-codegen` | no — build tool, own version line | — |

`@middag-io/react-pro` is proprietary, lives in another repository and does
not follow the version family of this file. The family rules (what each part of a version may carry,
deprecation, the previous-MAJOR security line, the compatibility matrix) are on
the hub page [Versioning and compatibility](https://docs.middag.dev/libraries/reference/versioning-and-compatibility).
This file lists the public surface of the three packages that follow them.

## Lifecycle

- **`2.0.0` is the first supported release.** Support starts there.
- The `0.x` line is pre-stable: it carried breaking changes in MINOR releases
  and there is no upgrade path from it. The cut is clean.
- Until `2.0.0` the three packages are on the `2.0.0-rc.N` prerelease line.
  Breaking work lands inside that interval; after the cut a break waits for
  the next MAJOR of the family.

## Pairing with `middag-io/ui`

`middag-io/ui` (PHP) is the producer of the page contract: its value objects
emit the JSON Schema that `@middag-io/ui-contracts` mirrors and that
`@middag-io/react` renders. The two packages ship `2.0.0` in the same block
release as the `ui` `2.0.0`, and each release states which `ui` it was proven
against:

- `packages/contracts/schema/SOURCE.json` records the `ui` release the mirror
  comes from, and `npm run contracts:verify-source` proves it in CI.
- The golden contract tests run the pair against that `ui`.
- The compatibility matrix on the hub page carries the proven pair per MAJOR.

A client release never carries schemas of a `ui` it was not proven against.

## The public surface

### `@middag-io/react`

Public and supported:

| Entry | What it is |
|---|---|
| `@middag-io/react` | the barrel: contracts types, `ContractPage`, the registries, the providers, the hooks and the theme helpers |
| `@middag-io/react/vite/css-isolate` | the Vite plugin that scopes the library's CSS to the plugin's root, `cssIsolate({ scope })` |
| `@middag-io/react/style.css` | the built stylesheet a host loads |
| `@middag-io/react/reui/*` | the vendored ReUI primitives, one module per file (see [Subpaths that resolve file by file](#subpaths-that-resolve-file-by-file)) |
| `@middag-io/react/utils/{storage,icons,icon-registry,table-query}`, `@middag-io/react/theme/{host-layout-detector,appearance,theme-context}` | host integration helpers |
| `@middag-io/react/theme.css`, `@middag-io/react/themes/*.css` | the theme token sheets |

The supported TypeScript surface is the set of exports of those entries, with
their signatures, as recorded in [`api-surface.json`](api-surface.json). A
change to it is a change to the promise: additive in a MINOR, breaking only in
a MAJOR of the family.

The CSS entries are a contract too, at the level of the documented token names
and the root contract below: a token documented on the docs site is removed
only in a MAJOR. That includes the two brand variables, which the library reads
and never declares: `--middag-brand`, the brand color, and
`--middag-brand-foreground`, the color of the text on it. The second one is
optional and wins over the color that the library calculates. A custom property
whose name starts with `--_` is private. The internal class names a component renders are not a
contract.

### The root contract

Several plugins, from one vendor or several, may run on one host page with
different versions of this package. Each one ships its own copy of the CSS,
scoped to its own root (decided in #212, built in #252):

- **The root.** The mount element carries the stable class `middag-root` and
  `data-middag-scope="<scope>"`, where `<scope>` is the plugin's component name
  (lowercase letters, digits, `_`, `-`). The host adapter writes both. Host
  rules on `.middag-root` keep matching every plugin.
- **The build.** `cssIsolate({ scope })` scopes every rule of the bundle to
  `.middag-root[data-middag-scope="<scope>"]`: the unwrapped utilities and
  reset, the library's own rules on `.middag-root`, the token blocks declared
  on `:root` and on the theme classes, and Tailwind's `@layer theme`. `scope`
  is required; without it the build fails and names the option.
- **Host page rules.** CSS in the plugin's bundle that targets the host page
  stays global: a selector that starts at the document with a qualifier or a
  combinator (`body.middag-active #app`, `html.x …`, `body > …`). Any other rule
  stays as written when `/*! middag-isolate: global */` precedes it (the `!`
  form survives minification).
- **Specificity.** The scoped root is **(0,2,0)**. The reset `S *` is (0,2,0),
  a token block (0,2,0) and a dark token block (0,3,0) (theme classes are
  matched through `:where()`), the utilities (0,3,0) and `!important`, the
  component decisions (0,4,0) or more.
- **Scoped and global.** Every token (`--primary`, `--space-*`, `--color-*`,
  `--elevation-*`…) lives on the scoped root, so a token override in one
  plugin does not reach another. The appearance switch stays global on
  purpose: `html.dark` (or `.dark` on any ancestor) and `data-theme="dark"`
  (on an ancestor or on the root itself), read by each scope.
- **Host overrides.** A host overrides a token of one plugin with
  `html .middag-root[data-middag-scope="<scope>"] { --primary: … }` (0,2,1),
  and in dark mode with `html.dark .middag-root[data-middag-scope="<scope>"]`
  (0,3,1); both win over the library's blocks whatever the load order.
- **Portals.** One container per scope, `#middag-portals-<scope>`, with
  `middag-root`, `data-middag-portals`, `data-middag-scope` and the theme of
  the root of the same scope, never of the first root on the page.
- **Runtime.** The host calls `registerMountElement(el)` with the element it
  passes to `createRoot`, and the scope is read from it. Without it, the only
  scoped root on the page is used; with several, the first one, and a warning
  in development names the fix.

### `@middag-io/react-inertia`

| Entry | What it is |
|---|---|
| `@middag-io/react-inertia/moodle` | the Inertia connector inside Moodle: `connect()`, `InertiaProvider`, `inertiaTransport` |
| `@middag-io/react-inertia/wordpress` | the same inside WordPress |

It asks for the exact version of `@middag-io/react` it was built with. The port it
implements (`Transport` and its types, `router`, `TransportProvider`, `usePage`,
`Link`) is part of the surface of `@middag-io/react`.

### `@middag-io/ui-contracts`

| Entry | What it is |
|---|---|
| `@middag-io/ui-contracts` | the generated types, the zod schemas and the contract metadata |
| `@middag-io/ui-contracts/types` | the types alone, with no runtime |
| `@middag-io/ui-contracts/meta` | `CONTRACT_VERSION`, `SCHEMA_HASH`, `PRODUCER` |
| `@middag-io/ui-contracts/schemas/*.json` | the mirrored JSON Schema files of the `ui` release |

Everything under those entries is **generated** from the `ui` schemas and is
never hand-written, so its surface moves when the mirror moves. Which wire
change is additive and which one breaks — open and control enums included — is
in [`packages/contracts/README.md`](packages/contracts/README.md), and the
compatibility gate (`npm run contracts:compat`) proves it against the base
branch on every pull request. A mirror pull request updates `api-surface.json`
in the same commit.

## Subpaths that resolve file by file

Decided in #222 before the `2.0.0` cut, one verdict per subpath:

| Subpath | Status |
|---|---|
| `./reui/*` | **Supported**, the whole directory (subfolders included). Only the form without an extension: `@middag-io/react/reui/button`. Each module is an entry of `api-surface.json` with its signatures. The `./reui/*.tsx` form is removed. |
| `./utils/storage`, `./utils/icons`, `./utils/icon-registry`, `./utils/table-query` | **Supported**, as explicit subpaths. The rest of `./utils/*` no longer resolves. |
| `./theme/host-layout-detector`, `./theme/appearance`, `./theme/theme-context` | **Supported**, as explicit subpaths. The rest of `./theme/*` no longer resolves; `./theme/*.css` and `./theme/*.txt` stay. |
| `./lib/*`, `./i18n/*`, `./shell/*`, `./blocks/*`, `./partials/*`, `./form/*` | **Internal.** They no longer resolve; what a host needs is on the barrel (`cn`, `renderLabel`, `NavErrorBoundary`, `PageActionButton`, `resolveActionTarget`, the blocks and partials it registers). `./i18n/locales/*.json` stays (data, not API). |
| `./schemas/*.json` | The JSON Schema files of the mirrored `ui` release, listed in the snapshot without signatures. |

Nothing public resolves from `src/` any more except the CSS sheets (`./theme.css`,
`./themes/*.css` and the token files they import), so the package no longer
ships `src/base` beyond `src/base/theme/*.css`, and the `MANIFEST.md` files of
`src/i18n` and `src/primitives/reui` are left out.

## What is not public

Everything else: every module under `src/` that the entries above do not
export, `demo/`, `tests/`, `scripts/`, the docs payload, the CLI internals and
`@middag-io/ui-contracts-codegen`. They may change or be removed in any
release.

## Deprecation

Where a removal can be announced in place, it is deprecated in a MINOR — a
`@deprecated` tag on the export, the replacement named in the tag and in the
`CHANGELOG` — and removed in the next MAJOR. A change that cannot be
deprecated in place ships in a MAJOR, with an entry in `UPGRADING.md`, which
starts at `2.0.0`.

Peer dependencies are part of the contract: the lowest supported React,
`@inertiajs/react` (of `@middag-io/react-inertia`) or Node version rises only in a MAJOR; support for a newer
one is added in a MINOR.

## The gate

```bash
npm run api:check    # fails when the surface changed and the snapshot did not
npm run api:update   # rewrite api-surface.json, to commit with the change
```

`api:check` runs in CI on every pull request. It reads the sources, not a
build. The snapshot is the declaration: a pull request that changes the public
surface carries the updated `api-surface.json` and says in its description what
moved and why the family rules allow it.
