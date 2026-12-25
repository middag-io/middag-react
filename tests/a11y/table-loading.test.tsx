/**
 * A table that is loading says so to screen readers (#266): the skeleton rows
 * are visual only, so the scroll region carries aria-busy and a status region
 * announces the load.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { DataTable } from "@/base/partials/DataTable";
import type { DataTableColumn } from "@/base/partials/DataTable/types";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => cleanup());

type Row = { id: string; name: string };
const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Name" }];
const rows: Row[] = [{ id: "1", name: "Bob" }];

describe("DataTable loading announcement", () => {
  it("marks the region busy and announces the load while loading", () => {
    render(
      <I18nProvider>
        <DataTable isLoading columns={columns} rows={rows} rowKey={(r) => r.id} />
      </I18nProvider>,
    );

    expect(screen.getByRole("region").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("status").textContent).toBe("Loading…");
  });

  it("keeps the status region empty and the region not busy once loaded", () => {
    render(
      <I18nProvider>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} />
      </I18nProvider>,
    );

    expect(screen.getByRole("region").hasAttribute("aria-busy")).toBe(false);
    expect(screen.getByRole("status").textContent).toBe("");
  });
});
