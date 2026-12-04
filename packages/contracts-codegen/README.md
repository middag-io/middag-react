# @middag-io/ui-contracts-codegen

Generator of the MIDDAG contracts packages (`@middag-io/ui-contracts`,
`@middag-io/ui-contracts-pro`). It reads the JSON Schemas a PHP producer
emits, mirrored in the package's `schema/` directory, and writes TypeScript
types and zod schemas. Development dependency only.

## Package layout

```
contracts.config.json   settings
schema/*.json           mirror of the producer's schemas
schema/SOURCE.json      repository, tag, commit and sha256 of each mirrored file
src/generated/          output: types.ts, schemas.ts, meta.ts, index.ts
```

`contracts.config.json`:

| Key                | Meaning                                                                                                                                                                                                                                         |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemas`          | mirrored files, in hash order                                                                                                                                                                                                                   |
| `idPrefix`         | every schema `$id` must start with it                                                                                                                                                                                                           |
| `forbiddenIds`     | text that must not appear in the mirror (the other tier's `$id`)                                                                                                                                                                                |
| `out`              | output directory                                                                                                                                                                                                                                |
| `producer`         | Composer package of the producer                                                                                                                                                                                                                |
| `externals`        | `$ref` prefix of another contracts package -> module to import from                                                                                                                                                                             |
| `aliases`          | extra zod export -> `$def`                                                                                                                                                                                                                      |
| `openEnums`        | `$def` names of string enums that also accept any other string (zod `z.union([z.enum([...]), z.string()])`, TS union plus `string & {}`); all other enums stay strict. Only for presentational enums: never for discriminators or control enums |
| `relaxBareObjects` | render a bare `{ "type": "object" }` as a string-keyed record                                                                                                                                                                                   |
| `disjointWith`     | contracts package directories whose `$def` names must not be redefined                                                                                                                                                                          |
| `commands`         | regenerate and check commands printed in the generated header                                                                                                                                                                                   |

## CLI

```bash
middag-contracts-gen [generate] [--package <dir>] [--source <dir>]
middag-contracts-gen check [--package <dir>]
middag-contracts-gen compat --base <dir> [--package <dir>]
middag-contracts-gen mirror --repository <owner/name> --ref <tag> [--path schema] [--package <dir>]
middag-contracts-gen verify-source [--package <dir>]
```

- `generate` reads the mirror only. `--source` copies a local directory into the
  mirror first, with a warning, and marks `SOURCE.json` as local.
- `check` fails on stale or orphaned output, on a mirror that does not match
  `SOURCE.json`, on a local mirror and on a `$def` name shared with a
  `disjointWith` package.
- `compat` compares a previous mirror with the current one and fails on a
  breaking change without an `x-contract-version` bump. When the base directory
  holds a `contracts.config.json`, its `schemas` list drives the base side, so a
  schema the base lists and the current config drops is a break
  (`<file>: schema removed`), or provisional when the base file's description
  starts with `Provisional:`. A schema new in the current config is additive.
- `mirror` fetches the schemas at a tag from GitHub, records the provenance,
  reports the compatibility level and regenerates. It does nothing when the tag
  carries the same schemas.
- `verify-source` fetches the files at the recorded commit and compares them
  with the mirror.

### Enum policy

A producer enum may carry `"x-enum-policy": "open" | "control"`. An `open` enum
is a vocabulary the client degrades on an unknown value, so a new value is
additive. A `control` enum is one the client acts on, so a new value is a break
(`<path>: enum value "x" added`) that needs a version bump or a listed
exception. The check fails closed: an enum without the annotation is treated as
`control`, so a new value is a break.

A change of policy is reported too: `open` to `control` (or `open` to no
annotation) tightens the contract and is a break
(`<path>: enum policy open -> control`); `control` (or no annotation) to `open`
is an addition.

### Compat exceptions

A producer release that has to break the wire on purpose, without bumping
`x-contract-version`, is listed in `compat-exceptions.json` at the package root
(next to `contracts.config.json`, not inside the mirrored `schema/`):

```json
[
  {
    "producerTag": "v2.0.0-rc.3",
    "accept": [{ "path": "BlockDescriptor", "change": "allOf added" }],
    "reason": "Why this break is accepted."
  }
]
```

The producer tag is the one the mirror records in `schema/SOURCE.json` (the
`--mirror` argument when mirroring). The gate accepts a break only when every
break matches an entry for that exact tag, with the exact path and change
(the text printed as `<path>: <change>`); anything else still fails. An entry
for the tag that matches no break fails too, so stale entries get removed
(except once the base mirror is already at that tag). Entries of other tags
are ignored. A removed `if`/`then`/`else`/`not` is a relaxation, reported as
`relaxed`, never a break or an addition.

### Provisional definitions

A `$def` whose `description` starts with `Provisional:` is outside the support
promise: the producer may change or remove it in any release. When the base
mirror marks a `$def` that way, the gate does not compare it and reports it as
`provisional, not compared`. The base mirror decides, so a stable `$def` that
becomes provisional is still compared in that release, and a provisional
`$def` promoted to stable (marker removed) is compared from the next release
on.

`mirror` and `verify-source` send `GITHUB_TOKEN` when it is set (needed for a
private producer). In GitHub Actions, `compat` and `mirror` write `level`
(`none`, `patch`, `additive`, `breaking`) and `changed` to `GITHUB_OUTPUT`.

## Output

- `types.ts`: one type per `$def` (json-schema-to-typescript).
- `schemas.ts`: one zod schema per `$def`, `<Name>Schema`, declared in
  dependency order; a recursive `$def` uses `z.lazy` and a `z.ZodType<Name>`
  annotation. Objects strip unknown keys.
- `meta.ts`: `CONTRACT_VERSION`, `SCHEMA_HASH` and `PRODUCER`.
- `index.ts`: barrel.

A `$ref` that matches an `externals` prefix becomes an import from the other
package (`import type` for the types, the `<Name>Schema` value for zod).
