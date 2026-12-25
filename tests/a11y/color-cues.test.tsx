/**
 * A second cue beyond colour (#206): a state drawn with no text beside it, and
 * the sort state of a table column, must differ in shape, not only in colour.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { DataTable } from "@/base/partials/DataTable";
import type { DataTableColumn } from "@/base/partials/DataTable/types";
import { StatusIndicator } from "@/base/partials/StatusIndicator";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => cleanup());

describe("StatusIndicator", () => {
  it("draws a different icon for each state, coloured by the state's text token", () => {
    const { container } = render(
      <I18nProvider>
        <StatusIndicator status="active" />
        <StatusIndicator status="pending" />
        <StatusIndicator status="failed" />
        <StatusIndicator status="inactive" />
      </I18nProvider>,
    );
    const icons = Array.from(container.querySelectorAll("svg[data-tone]"));

    expect(icons.map((icon) => icon.getAttribute("data-tone"))).toEqual([
      "success",
      "warning",
      "danger",
      "neutral",
    ]);
    expect(new Set(icons.map((icon) => icon.innerHTML)).size).toBe(4);
    expect(icons[2].getAttribute("class")).toContain("text-destructive-text");
    expect(icons.every((icon) => icon.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("names a state with no label for screen readers, not with an aria-label on a span", () => {
    const { container } = render(
      <I18nProvider>
        <StatusIndicator status="failed" />
        <StatusIndicator status="active" label="Online" />
      </I18nProvider>,
    );

    expect(container.querySelector("[aria-label]")).toBeNull();
    expect(screen.getByText("Status: failed").className).toContain("sr-only");
    expect(screen.queryByText("Status: active")).toBeNull();
    expect(screen.getByText("Online")).toBeDefined();
  });

  it("draws an unknown status with the neutral icon and keeps its name", () => {
    const { container } = render(
      <I18nProvider>
        <StatusIndicator status="plasma" />
      </I18nProvider>,
    );

    expect(container.querySelector("svg")?.getAttribute("data-tone")).toBe("neutral");
    expect(screen.getByText("Status: plasma").className).toContain("sr-only");
  });
});

describe("DataTable sort indicator", () => {
  type Row = { id: string; name: string };
  const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Name", sortable: true }];
  const rows: Row[] = [
    { id: "1", name: "Bob" },
    { id: "2", name: "Alice" },
  ];

  it("draws a library icon whose shape changes with the sort state", () => {
    render(
      <I18nProvider>
        <DataTable clientSide columns={columns} rows={rows} rowKey={(r) => r.id} />
      </I18nProvider>,
    );
    const header = screen.getByRole("button", { name: /Name/ });
    const icon = () => header.querySelector("svg[data-sort]")!;

    const drawings: string[] = [];
    for (const state of ["none", "asc", "desc"]) {
      expect(icon().getAttribute("data-sort")).toBe(state);
      expect(header.textContent).not.toMatch(/[▲▼]/);
      drawings.push(icon().innerHTML);
      fireEvent.click(header);
    }

    expect(new Set(drawings).size).toBe(3);
    expect(icon().getAttribute("data-sort")).toBe("none");
  });
});
