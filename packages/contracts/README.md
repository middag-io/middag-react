# @middag-io/ui-contracts

TypeScript types and zod schemas of the MIDDAG UI wire contract: the page
contract, fragment and shared props payloads a PHP host sends to the React
frontend through Inertia.

The source of truth is PHP. The value objects of
[`middag-io/ui`](https://github.com/middag-io/middag-php-ui) emit JSON Schema
(draft 2020-12) with `composer emit:schemas`; this package mirrors those
schemas from a tagged release and generates the TypeScript from them. Nothing
here is written by hand.

```
middag-io/ui value objects -> schema/*.json (php-ui release tag)
  -> packages/contracts/schema/ (mirror + SOURCE.json)
  -> @middag-io/ui-contracts-codegen
  -> src/generated/ -> dist/ -> npm
```

## Install

```bash
npm install @middag-io/ui-contracts zod
```

Published to public npm, with a copy on GitHub Packages. `zod` is an optional
peer: the types alone (`@middag-io/ui-contracts/types`) need no runtime.

## Use

```ts
import type { PageContract, Fragment, SharedProps } from "@middag-io/ui-contracts";
import { PageContractSchema, pageContractSchemaCore } from "@middag-io/ui-contracts";
import { CONTRACT_VERSION, SCHEMA_HASH, PRODUCER } from "@middag-io/ui-contracts/meta";
import pageContract from "@middag-io/ui-contracts/schemas/page-contract.json";
```

| Entry | Contents |
|---|---|
| `.` | types, zod schemas and contract metadata |
| `./types` | types only |
| `./meta` | `CONTRACT_VERSION`, `SCHEMA_HASH`, `PRODUCER` (repository, tag and commit of the mirrored release) |
| `./schemas/*.json` | the raw JSON Schemas and `SOURCE.json` |

Every `$def` has a type (`PageContract`) and a zod schema (`PageContractSchema`).
`pageContractSchemaCore`, `fragmentSchemaCore` and `sharedPropsSchemaCore` are
kept as aliases of the three roots.

The zod schemas are lenient: an object strips unknown keys instead of rejecting
them, so a newer producer or a host overlay does not break validation. The
TypeScript types keep the strict shape.

## Versioning

From `2.0.0` this package joins the MIDDAG library **version family**: it shares the
MAJOR with the PHP libraries and with `@middag-io/react`, and it ships `2.0.0` in the
same block release as `middag-io/ui`, the producer of the schemas it mirrors. Until
that cut it is on the `2.0.0-rc.N` prerelease line. `@middag-io/ui-contracts-codegen`
is not in the family and keeps its own version line.

A wire change still decides which part moves:

| Wire change | npm |
|---|---|
| breaking (`x-contract-version` goes up) | major, coordinated across the family |
| additive: new `$def`, new optional field, new value of an open enum | minor |
| new value of a control enum | major, coordinated across the family |
| regeneration with no wire change | patch |

A break ships only in a MAJOR from `2.0.0`, so a mirror that breaks the wire lands
inside the rc interval or waits for the next family MAJOR. The rules are on the hub page
[Versioning and compatibility](https://docs.middag.dev/libraries/reference/versioning-and-compatibility);
what is public and supported is [`API-STABILITY.md`](../../API-STABILITY.md).

### Open and control enums

The producer (`middag-io/ui`) splits its enums in two kinds; the split is in its
`API-STABILITY.md`, section "Enum evolution on the wire", and in
`contracts.config.json` (`openEnums`).

| Kind | Enums | Type and schema here | New value |
|---|---|---|---|
| Open | `ActionIntent`, `NotificationLevel`, `ThemeMode`, `ValueFormat`, `ColumnVariant`, `FilterType`, `ChartType`, `FormComponent`, `FieldType` | TS union plus `string & {}`; zod `z.union([z.enum([...]), z.string()])`: an unknown value passes | minor |
| Control | `HttpMethod` (also the form `submitMethod`), `ActionTargetKind`, `FragmentKind`, `RegionUpdateMode`, `RenderTarget`, `ConditionOperator` (the condition `operator`), `documentScope` | strict union; zod `z.enum([...])`: an unknown value fails validation | major |

A consumer of an open enum must handle a value it does not know: give every
`switch` a `default` branch that degrades the element instead of failing.
`@middag-io/react` renders an unknown `ActionIntent` in the danger style.
Discriminators (`kind`, `type`, an inline `component`) stay strict.

The compatibility gate compares a new mirror with the previous one and fails
when a schema file, a `$def` or a field is removed, a field becomes required or
a type narrows without an `x-contract-version` bump.

## FREE and PRO

This package carries only what `middag-io/ui` emits (`$id` under
`https://ui-docs.middag.io/`). The premium contract lives in
`@middag-io/ui-contracts-pro`, generated from `middag-io/core`, which depends on
this package as a peer and references its types instead of copying them. The
generator refuses a schema with a premium `$id`, and `pack-check` fails if the
tarball mentions the premium host or declares a `$def` the FREE schemas do not
define.

## Updating the mirror

A php-ui release dispatches an event to this repository; the
`Contracts mirror` workflow copies `schema/` from the tag, records it in
`schema/SOURCE.json`, regenerates the sources and opens a pull request. Nothing
happens when the release carries the same schemas.

By hand, from the repository root:

```bash
npm run contracts:mirror -- v1.10.1
```

During the 2.0.0 release candidates the php-ui release workflow does not send
the `php-ui-released` dispatch for a prerelease tag (a tag with a hyphen), so
the mirror of an rc runs by hand, with `GITHUB_TOKEN` set:
`npm run contracts:mirror -- v2.0.0-rc.9`. The dispatch fires again from the
stable 2.0.0.

For local development against an unreleased php-ui checkout:

```bash
node packages/contracts-codegen/bin/middag-contracts-gen.mjs --package packages/contracts --source ../middag-php-ui/schema
```

That marks `SOURCE.json` as local, and the drift gate fails until a release is
mirrored, so a local mirror cannot be merged by accident.

## Gates (repository root)

| Command | Checks |
|---|---|
| `npm run gen:contracts:check` | generated sources, orphans, `SOURCE.json` hashes, engine copy |
| `npm run contracts:verify-source` | the mirror equals the files at the recorded php-ui commit (network) |
| `npm run contracts:build` + `npm run contracts:pack-check` | build and tarball contents |
