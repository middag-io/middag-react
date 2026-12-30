// @vitest-environment node
/**
 * Every key that a page may carry is in one of three places: the code reads it
 * from the generated type (keys-read.ts asks the TypeScript checker), or it is
 * in READ_BY, with the file that reads it through a type of its own, or it is in
 * IGNORED, with the reason. An entry that is not true any more fails too, so a
 * key that begins to be read leaves the list.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { keysRead } from "./keys-read";

const ROOT = join(import.meta.dirname, "..", "..");

/** `Definition.key` -> why the Community client does not read it. */
const IGNORED: Record<string, string> = {
  // Of the Pro client.
  "PageContract.help": "contextual help is rendered by the Pro client only",
  "PageContract.inspector": "the inspector is rendered by the Pro client only",
  "PageProps.help": "contextual help is rendered by the Pro client only",
  "PageProps.inspector": "the inspector is rendered by the Pro client only",
  "InspectorDescriptor.endpoint": "the inspector is rendered by the Pro client only",
  "InspectorDescriptor.width": "the inspector is rendered by the Pro client only",
  "InspectorDescriptor.poll": "the inspector is rendered by the Pro client only",
  "NavigationNode.icon": "the Community shells draw the menu with no icons",
  "NavigationNode.entityType": "a hint for the icon, that the Community shells do not draw",
  "NavigationNode.drilldown": "a hint for the client shell; the Community shells do not read it",
  "NavigationNode.collapsible": "the Community shells draw every group open",
  "NavigationNode.defaultOpen": "the Community shells draw every group open",
  "NavigationNode.active": "the Community shells compare the key with NavigationTree.activeKey",
  // Forms in steps.
  "FormPanelBlockData.steps": "multi-step forms are not rendered by the first-party client",
  "FormPanelBlockData.multiStep": "multi-step forms are not rendered by the first-party client",
  "FormStep.id": "multi-step forms are not rendered by the first-party client",
  "FormStep.label": "multi-step forms are not rendered by the first-party client",
  "FormStep.fields": "multi-step forms are not rendered by the first-party client",
  "FormStep.help": "multi-step forms are not rendered by the first-party client",
  // Hints and envelope keys the Community client does not act on.
  "SharedProps.errors": "the connector reads it, and gives it to onError of the visit",
  "BlockDescriptor.deferred": "the client reads meta.lazyProp, not the deferred flag",
  "BlockDescriptor.variant": "a block reads the variant of its own data",
  "BlockDescriptor.subtitle": "no block draws a subtitle",
  "BlockDescriptor.actions": "a block draws the actions of its own data",
  "PollConfig.endpoint": "the client asks the page again for the block, and not another address",
  "SharedAuth.roles": "the Community client reads capabilities, not roles",
  // Carried on the wire, not used by the Community blocks today.
  "Breadcrumb.external": "a crumb opens in the same tab, also when it is of another site",
  "TableDisplayOptions.perPage": "the size of the page comes in the pagination",
  "TableDisplayOptions.selectable": "table display options are not read by the Community client",
  "TableDisplayOptions.sortColumn": "table display options are not read by the Community client",
  "TableDisplayOptions.sortDirection": "table display options are not read by the Community client",
  "ConditionalAction.disabled": "the action of a row is disabled by disabledWhen",
  "ConditionalAction.loading": "the action of a row is loading by loadingWhen",
  "ActionGridItem.intent": "every card of the grid has the same button",
  "DenseTableColumnDef.options": "no cell of the Community client has options",
  "DenseTablePagination.lastPage":
    "the Community client derives the last page from total and perPage",
  "RichStatusValue.icon": "a state is drawn with its words and its colour",
  "DetailPanelBlockData.columns": "the panel draws one field in each line",
  "ActivityTimelineBlockData.limit": "the Community client renders every entry it receives",
};

/** `Definition.key` -> the file that reads it through a type written by hand. */
const READ_BY: Record<string, string> = {
  "PageContract.page": "src/base/shell/BasicShell.tsx",
  "PageContract.layout": "src/engine/ContractPage.tsx",
  "PageProps.contract": "src/base/shell/BasicShell.tsx",
  "PageProps.overlay": "src/engine/ContractPage.tsx",
  "PageProps.editablePanel": "src/base/shell/BasicShell.tsx",
  "PageMeta.actions": "src/base/shell/BasicShell.tsx",
  "LayoutDescriptor.regions": "src/base/layout/StackLayout.tsx",
  "BlockDescriptor.data": "src/base/blocks/FormPanelBlock.tsx",
  "EditablePanelDescriptor.endpoint": "src/base/shell/partials/EditablePanelProvider.tsx",
  "EditablePanelDescriptor.submitEndpoint": "src/base/shell/partials/EditablePanelProvider.tsx",
  "EditablePanelDescriptor.submitMethod": "src/base/shell/partials/EditablePanelProvider.tsx",
  "EditablePanelDescriptor.width": "src/base/shell/partials/EditablePanelProvider.tsx",
  "SharedProps.csrfToken": "src/base/shell/BasicShell.tsx",
  "SharedProps.locale": "src/i18n/I18nProvider.tsx",
  "SharedTheme.strings": "src/i18n/I18nProvider.tsx",
  "Action.capability": "src/lib/actions/capability.ts",
  "ConditionalAction.capability": "src/lib/actions/capability.ts",
  "ActionGridItem.capability": "src/lib/actions/capability.ts",
  "ActionGridItem.target": "src/base/blocks/ActionGridBlock.tsx",
  "ActionGridItem.confirmation": "src/base/blocks/ActionGridBlock.tsx",
  "ActionGridBlockData.items": "src/base/blocks/ActionGridBlock.tsx",
  "DenseTablePagination.total": "src/base/partials/DataTable/index.tsx",
  "DenseTableFilterDef.key": "src/base/partials/FilterBar/index.tsx",
  "DenseTableFilterDef.type": "src/base/partials/FilterBar/index.tsx",
  "StatusStripItem.key": "src/base/partials/StatusBar/index.tsx",
  "StatusStripItem.value": "src/base/partials/StatusBar/index.tsx",
  "StatusStripItem.tone": "src/base/partials/StatusBar/index.tsx",
  "StatusStripItem.href": "src/base/partials/StatusBar/index.tsx",
  "DetailPanelFieldDef.copyable": "src/base/partials/DetailSection/index.tsx",
  "DetailPanelSectionDef.defaultCollapsed": "src/base/partials/DetailSection/index.tsx",
  "ActivityTimelineEntry.detail": "src/base/partials/TimelineList/index.tsx",
  "FormFieldDocumentMask.pattern": "src/base/form/fields/DocumentField.tsx",
  "FormFieldDocumentMask.maxLength": "src/base/form/fields/DocumentField.tsx",
  "FormFieldDocumentMask.placeholder": "src/base/form/fields/DocumentField.tsx",
  "FormPanelBlockData.action": "src/base/blocks/FormPanelBlock.tsx",
  "FormPanelBlockData.method": "src/base/blocks/FormPanelBlock.tsx",
  "FormPanelBlockData.schema": "src/base/blocks/FormPanelBlock.tsx",
  "FormPanelBlockData.values": "src/base/blocks/FormPanelBlock.tsx",
  "FormPanelBlockData.errors": "src/base/blocks/FormPanelBlock.tsx",
  "FormPanelBlockData.meta": "src/base/blocks/FormPanelBlock.tsx",
};

/** Definitions of the schema that no page can carry, so there is nothing to read. */
const NOT_ON_A_PAGE: Record<string, string> = {
  Fragment: "provisional shape, no reader yet",
  ActionResult: "provisional shape, no reader yet",
  RegionUpdate: "provisional shape, no reader yet",
  Identity: "the person comes as SharedAuth",
  TableConfig: "the table comes as DenseTableBlockData",
  Column: "of TableConfig",
  FilterDefinition: "of TableConfig",
  Pagination: "the table has a DenseTablePagination",
};

const schema = JSON.parse(
  readFileSync(join(ROOT, "packages/contracts/schema/page-props.json"), "utf8"),
) as { $defs: Record<string, { properties?: Record<string, unknown> }> };

function definitionsIn(node: unknown): string[] {
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === "$ref" ? [String(value).split("/").at(-1)!] : definitionsIn(value),
  );
}

/** A row of a table is open in the schema, and these are what a cell may hold. */
const CELL_VALUES = [
  "AnnotatedValue",
  "LinkGroupItem",
  "LinkStatusItem",
  "ProgressValue",
  "RichStatusValue",
];
// The page, and what the host shares with every page.
const onAPage = new Set(["PageProps", "SharedProps", ...CELL_VALUES]);
// A Set goes on over what is added to it on the way.
for (const definition of onAPage) {
  definitionsIn(schema.$defs[definition]).forEach((name) => onAPage.add(name));
}

const withKeys = Object.entries(schema.$defs).filter(([, { properties }]) => properties);
const pageKeys = withKeys
  .filter(([definition]) => onAPage.has(definition))
  .flatMap(([definition, { properties }]) =>
    Object.keys(properties!).map((key) => `${definition}.${key}`),
  );
const read = keysRead();

describe("wire keys read by the Community client", () => {
  it("covers the schema", () => {
    expect(pageKeys.length).toBeGreaterThan(200);
    expect(read.size).toBeGreaterThan(150);
  });

  it("reads every key of a page, or says why not", () => {
    const listed = [...Object.keys(IGNORED), ...Object.keys(READ_BY)];
    expect([...pageKeys.filter((key) => !read.has(key))].sort()).toEqual(listed.sort());
  });

  it("names a file that has the key", () => {
    const wrong = Object.entries(READ_BY).filter(([entry, file]) => {
      const code = readFileSync(join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      return !new RegExp(`\\b${entry.split(".")[1]}\\b`).test(code);
    });
    expect(wrong).toEqual([]);
  });

  it("knows the definitions that no page carries", () => {
    const outside = withKeys.map(([definition]) => definition).filter((name) => !onAPage.has(name));
    expect(outside.sort()).toEqual(Object.keys(NOT_ON_A_PAGE).sort());
  });

  it("does not take another thing with the same name for the key", () => {
    // The sidebar has a prop defaultOpen, and the menu of the page is not it.
    expect(readFileSync(join(ROOT, "src/primitives/reui/sidebar.tsx"), "utf8")).toContain(
      "defaultOpen",
    );
    expect(read.has("NavigationNode.defaultOpen")).toBe(false);
    expect(read.has("NavigationNode.badge")).toBe(true);
  });
});
