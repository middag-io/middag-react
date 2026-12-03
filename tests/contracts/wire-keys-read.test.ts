// @vitest-environment node
/**
 * Wire-key conformance: every property the contract schemas declare is either
 * read by the Community client (the key appears in code under src/, outside the
 * generated contract mirror and the example gallery) or is listed below as
 * ignored, with the reason. A key that the wire carries but nothing reads, and
 * that is not listed, fails here — so a new key cannot ship unrendered by
 * accident. The same list feeds the conformance table of the docs hub.
 *
 * Reading is detected by name over the source with comments removed: a key
 * counts as read when its name appears as a word in code. That is deliberately
 * coarse (a name read for another definition counts, and a few listed keys
 * share a name with unrelated code), so the ignore list below is the precise
 * statement of what is not rendered.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");

interface SchemaDef {
  properties?: Record<string, unknown>;
}

/** `Definition.key` -> why the Community client does not read it. */
const IGNORED: Record<string, string> = {
  // Provisional wire shapes: outside the support promise until a first-party
  // client reads them.
  "Fragment.customType": "provisional shape, no reader yet",
  "ActionResult.redirect": "provisional shape, no reader yet",
  "ActionResult.refreshBlocks": "provisional shape, no reader yet",
  "ActionResult.fragments": "provisional shape, no reader yet",
  // Not rendered by the Community client.
  "FormPanelBlockData.steps": "multi-step forms are not rendered by the first-party client",
  "FormPanelBlockData.multiStep": "multi-step forms are not rendered by the first-party client",
  "FormStep.help": "multi-step forms are not rendered by the first-party client",
  "PageContract.help": "contextual help is rendered by the Pro client only",
  "PageContract.inspector": "the inspector is rendered by the Pro client only",
  "PageProps.help": "contextual help is rendered by the Pro client only",
  "PageProps.inspector": "the inspector is rendered by the Pro client only",
  // Hints and envelope keys the Community client does not act on.
  "PageContract.version": "the client validates the shape and does not branch on the version",
  "Fragment.version": "provisional shape, no reader yet",
  "PageProps.editablePanel":
    "the page-level editable panel config is not rendered by the Community client",
  "BlockDescriptor.deferred": "the client reads meta.lazyProp, not the deferred flag",
  "NavigationNode.drilldown": "a hint for the client shell; the Community shells do not read it",
  // Carried on the wire, not used by the Community blocks today.
  "TableDisplayOptions.selectable": "table display options are not read by the Community client",
  // The name check alone would pass: the filters primitive has its own
  // `searchable` field option, unrelated to the table's display options.
  "TableDisplayOptions.searchable": "table display options are not read by the Community client",
  "ActivityTimelineBlockData.limit": "the Community client renders every entry it receives",
  "Identity.roles": "the Community client reads capabilities, not roles",
  "SharedAuth.roles": "the Community client reads capabilities, not roles",
  "TableDisplayOptions.sortColumn": "table display options are not read by the Community client",
  "TableDisplayOptions.sortDirection": "table display options are not read by the Community client",
  "Column.formatOptions": "column format options are not read by the Community client",
  "DenseTableColumnDef.formatOptions": "column format options are not read by the Community client",
  "Pagination.lastPage": "the Community client derives the last page from total and perPage",
  "DenseTablePagination.lastPage":
    "the Community client derives the last page from total and perPage",
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return name === "generated" || name === "examples" ? [] : sourceFiles(path);
    }
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

function stripComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

const code = sourceFiles(join(ROOT, "src"))
  .map((file) => stripComments(readFileSync(file, "utf8")))
  .join("\n");

function isRead(key: string): boolean {
  return new RegExp(`(?<![\\w$])${key}(?![\\w$])`).test(code);
}

const schema = JSON.parse(
  readFileSync(join(ROOT, "packages/contracts/schema/page-props.json"), "utf8"),
) as { $defs: Record<string, SchemaDef> };

const wireKeys = Object.entries(schema.$defs).flatMap(([definition, def]) =>
  Object.keys(def.properties ?? {}).map((key) => ({ definition, key })),
);

describe("wire keys read by the Community client", () => {
  it("covers the schema bundle", () => {
    expect(wireKeys.length).toBeGreaterThan(100);
  });

  it("reads every key or lists it as ignored", () => {
    const unexplained = wireKeys
      .filter(({ definition, key }) => !isRead(key) && !(`${definition}.${key}` in IGNORED))
      .map(({ definition, key }) => `${definition}.${key}`);

    expect(unexplained, "wire keys that nothing reads and that are not listed as ignored").toEqual(
      [],
    );
  });

  it("lists only keys that exist in the schema", () => {
    const known = new Set(wireKeys.map(({ definition, key }) => `${definition}.${key}`));
    const gone = Object.keys(IGNORED).filter((entry) => !known.has(entry));

    expect(gone, "ignored entries that no longer exist in the schema").toEqual([]);
  });
});
