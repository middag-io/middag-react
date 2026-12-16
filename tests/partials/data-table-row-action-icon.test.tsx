/**
 * A row action in the icon variant (the default) draws its icon. With no icon
 * it used to draw nothing at all: an empty ghost button the user cannot see,
 * revealed only by the tooltip on hover (#224). It falls back to the label.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { DataTable } from "@/base/partials/DataTable";
import type { DataTableColumn, DataTableRowAction } from "@/base/partials/DataTable/types";
import { I18nProvider } from "@/i18n/I18nProvider";

type Row = { id: string; name: string };

function renderAction(action: Partial<DataTableRowAction<Row>>) {
  const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Name" }];
  render(
    <I18nProvider>
      <DataTable
        columns={columns}
        rows={[{ id: "u1", name: "Alice" }]}
        rowKey={(r) => r.id}
        rowActions={[{ id: "close", label: "Close", onAction: vi.fn(), ...action }]}
      />
    </I18nProvider>,
  );
  return screen.getByTestId("row-action-close");
}

describe("DataTable row action without an icon", () => {
  afterEach(() => cleanup());

  it("shows the label when the icon variant has no icon", () => {
    expect(renderAction({}).textContent).toContain("Close");
  });

  it("keeps the accessible name", () => {
    expect(renderAction({}).getAttribute("title")).toBe("Close");
  });

  it("sizes the button for text, not as a square icon button", () => {
    expect(renderAction({}).getAttribute("data-size")).toBe("xs");
  });

  it("keeps the square icon size when the action has an icon", () => {
    expect(renderAction({ icon: "delete" }).getAttribute("data-size")).toBe("icon-xs");
  });

  it("still draws the icon alone when the action has one", () => {
    const button = renderAction({ icon: "delete" });
    expect(button.querySelector("svg")).not.toBeNull();
    expect(button.textContent).toBe("");
  });
});
