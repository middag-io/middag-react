/**
 * DataTable row action buttons pick their variant from the action intent:
 * success, warning and info in role colors, link as a link, unknown as
 * destructive (fail safe), default as the neutral outline.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { DataTable } from "@/base/partials/DataTable";
import type { DataTableColumn, DataTableRowAction } from "@/base/partials/DataTable/types";
import { I18nProvider } from "@/i18n/I18nProvider";

type Row = { id: string; name: string };

function renderWith(intent: string | undefined) {
  const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Name" }];
  const action: DataTableRowAction<Row> = {
    id: "act",
    label: "Act",
    variant: "button",
    intent,
    onAction: vi.fn(),
  };
  render(
    <I18nProvider>
      <DataTable
        columns={columns}
        rows={[{ id: "u1", name: "Alice" }]}
        rowKey={(r) => r.id}
        rowActions={[action]}
      />
    </I18nProvider>,
  );
  return screen.getByTestId("row-action-act");
}

describe("DataTable row action intent", () => {
  afterEach(() => cleanup());

  it.each(["success", "warning", "info"])("paints %s with its role color", (intent) => {
    const button = renderWith(intent);
    expect(button.getAttribute("data-variant")).toBe("default");
    expect(button.getAttribute("data-intent")).toBe(intent);
  });

  it.each([
    ["link", "link"],
    ["danger", "destructive"],
    ["nuke", "destructive"],
    ["default", "outline"],
    [undefined, "outline"],
  ])("renders the %s intent as %s", (intent, variant) => {
    expect(renderWith(intent).getAttribute("data-variant")).toBe(variant);
  });
});
