# API Stability

This document defines what is public and supported in the packages this
repository publishes, from `2.0.0`, so the host plugins that render MIDDAG
pages — `moodle-local_middag` and `wp-plugin-middag` — and any other consumer
can depend on them without guessing.

Two packages here are in the MIDDAG library **version family** and share its
MAJOR with the PHP libraries:

| Package | In the family | Supported from |
|---|---|---|
| `@middag-io/react` | yes | `2.0.0` |
| `@middag-io/ui-contracts` | yes | `2.0.0` |
| `@middag-io/ui-contracts-codegen` | no — build tool, own version line | — |

`@middag-io/react-pro` is proprietary, lives in another repository and keeps
its own line. The family rules (what each part of a version may carry,
deprecation, the previous-MAJOR security line, the compatibility matrix) are on
the hub page [Versioning and compatibility](https://docs.middag.dev/libraries/reference/versioning-and-compatibility).
This file lists the public surface of the two packages that follow them.

## Lifecycle

- **`2.0.0` is the first supported release.** Support starts there.
- The `0.x` line is pre-stable: it carried breaking changes in MINOR releases
  and there is no upgrade path from it. The cut is clean.
- Until `2.0.0` the two packages are on the `2.0.0-rc.N` prerelease line.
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
| `@middag-io/react/vite/css-isolate` | the Vite plugin that scopes the library's CSS to `.middag-root` |
| `@middag-io/react/style.css` | the built stylesheet a host loads |
| `@middag-io/react/theme.css`, `@middag-io/react/themes/*.css` | the theme token sheets |

The supported TypeScript surface is the set of exports of those entries, with
their signatures, as recorded in [`api-surface.json`](api-surface.json). A
change to it is a change to the promise: additive in a MINOR, breaking only in
a MAJOR of the family.

The CSS entries are a contract too, at the level of the documented token names
and the `.middag-root` scope: a token documented on the docs site is removed
only in a MAJOR. The internal class names a component renders are not a
contract.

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

`./reui/*`, `./blocks/*`, `./form/*`, `./partials/*`, `./shell/*`, `./utils/*`,
`./theme/*`, `./lib/*`, `./i18n/*` and `./schemas/*.json` resolve to one module
per file — several hundred modules, some of them straight from `src/`.

**They are not supported surface.** They are reachable, and the snapshot lists
what each one resolves to today so that a file appearing or disappearing is
visible in review, but no promise covers them: a module under a wildcard
subpath may change or go away in any release, including a PATCH. Which of them
join the supported surface, and in what shape, is decided before the `2.0.0`
cut.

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
`@inertiajs/react` or Node version rises only in a MAJOR; support for a newer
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
