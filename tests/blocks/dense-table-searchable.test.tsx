/**
 * `options.searchable` of a dense table says whether the table offers a search
 * box, and a column's own `searchable` says whether the search reads it. The
 * table used to draw the box unconditionally and search every value of a row,
 * so both keys travelled on the wire and did nothing.
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import type { DenseTableBlockData } from "@/contracts/block-data";

import { block, denseTableData } from "../helpers";

const PLACEHOLDER = "Search…";

async function renderTable(data: Record<string, unknown>, clientSide = false) {
  const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
  const { I18nProvider } = await import("@/i18n/I18nProvider");
  render(
    <I18nProvider>
      <DenseTableBlock
        block={block(
          "dense_table",
          "t",
          data as unknown as DenseTableBlockData,
          clientSide ? { meta: { clientSide: true } } : {},
        )}
      />
    </I18nProvider>,
  );
}

function options(searchable: boolean) {
  return { perPage: 10, sortDirection: "asc", selectable: false, searchable };
}

describe("a dense table that says whether it is searchable", () => {
  afterEach(() => cleanup());

  it("offers no search box when options.searchable is false", async () => {
    await renderTable({ ...denseTableData(), options: options(false) });

    expect(screen.queryByPlaceholderText(PLACEHOLDER)).toBeNull();
  });

  it("offers the search box when options.searchable is true", async () => {
    await renderTable({ ...denseTableData(), options: options(true) });

    expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeNull();
  });

  it("offers the search box when the table sends no options", async () => {
    await renderTable(denseTableData());

    expect(screen.queryByPlaceholderText(PLACEHOLDER)).not.toBeNull();
  });
});

describe("a dense table whose columns say which the search reads", () => {
  afterEach(() => cleanup());

  const rows = [
    { id: 1, name: "Ada", email: "grace@example.com", status: "active" },
    { id: 2, name: "Grace", email: "ada@example.com", status: "active" },
  ];

  // Only a client-side table filters in the browser: a server-side one sends
  // the term to the host, which decides what it reads. The column key is a
  // client concern, so these read the client-side table.
  async function searchFor(term: string, columns: Record<string, unknown>[]) {
    await renderTable({ ...denseTableData(), columns, rows }, true);
    fireEvent.change(screen.getByPlaceholderText(PLACEHOLDER), { target: { value: term } });
  }

  // The search input is debounced, so every assertion waits for the filter.
  it("reads only the columns marked searchable", async () => {
    await searchFor("grace", [
      { key: "name", label: "Name", searchable: true },
      { key: "email", label: "Email", searchable: false },
    ]);

    // "grace" is Grace's name and Ada's email. Only the name column is read,
    // so Ada must not match on her email.
    await waitFor(() => expect(screen.queryByText("Ada")).toBeNull());
    expect(screen.queryByText("Grace")).not.toBeNull();
  });

  it("reads every column when none of them says", async () => {
    // "ada@" appears only in Grace's email, so a match proves the email column
    // was read and that the filter ran at all.
    await searchFor("ada@", [
      { key: "name", label: "Name" },
      { key: "email", label: "Email" },
    ]);

    await waitFor(() => expect(screen.queryByText("Ada")).toBeNull());
    expect(screen.queryByText("Grace")).not.toBeNull();
  });
});
