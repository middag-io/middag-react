import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { block, cardGridData } from "../helpers";

// Mutable inspector state so individual tests can toggle enabled/selectedId.
// The `mock` prefix is required for vitest to allow referencing it inside the
// hoisted vi.mock factory.
const mockSelect = vi.fn();
const mockInspector: {
  select: typeof mockSelect;
  selectedId: string | number | null;
  enabled: boolean;
} = {
  select: mockSelect,
  selectedId: null,
  enabled: false,
};

vi.mock("@/base/context/InspectorContext", () => ({
  useInspector: () => mockInspector,
}));

describe("CardGridBlock", () => {
  afterEach(() => {
    cleanup();
    mockSelect.mockReset();
    mockInspector.selectedId = null;
    mockInspector.enabled = false;
  });

  it("renders item names from rows", async () => {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("card_grid", "test-cards", cardGridData());

    render(
      <I18nProvider>
        <CardGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // Item name appears in both h3 and column value, so use getAllByText
    expect(screen.getAllByText("Item One").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Item Two").length).toBeGreaterThan(0);
  });

  it("renders column labels in default variant", async () => {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("card_grid", "test-cards-cols", cardGridData());

    render(
      <I18nProvider>
        <CardGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // Status column rendered as key-value pair
    expect(screen.getAllByText("Status").length).toBeGreaterThan(0);
  });

  it("draws the empty-state title with the heading style", async () => {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = { ...cardGridData(), rows: [], emptyState: { title: "No cards yet" } };
    render(
      <I18nProvider>
        <CardGridBlock block={block("card_grid", "test-cards-type", data)} />
      </I18nProvider>,
    );
    expect(screen.getByText("No cards yet").className).toContain("type-heading-md");
  });

  it("renders empty state when rows are empty and emptyState provided", async () => {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = {
      ...cardGridData(),
      rows: [],
      emptyState: {
        title: "No cards yet",
        description: "Create your first card",
      },
    };
    const descriptor = block("card_grid", "test-cards-empty", data);

    render(
      <I18nProvider>
        <CardGridBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("No cards yet")).toBeDefined();
    expect(screen.getByText("Create your first card")).toBeDefined();
  });

  it("selects rows by string/UUID id without numeric coercion", async () => {
    mockInspector.enabled = true;
    mockInspector.selectedId = "uuid-2";

    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = {
      ...cardGridData(),
      rows: [
        { id: "uuid-1", name: "Item One", status: "Active" },
        { id: "uuid-2", name: "Item Two", status: "Inactive" },
      ],
    };
    const descriptor = block("card_grid", "test-cards-strid", data);

    render(
      <I18nProvider>
        <CardGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // The card is not a button, because it holds others: "Open" and its name is.
    const open = ["Item One", "Item Two"].map((name) =>
      screen.getByRole("button", { name: `Open ${name}` }),
    );
    expect(open.map((button) => button.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(document.querySelectorAll("button button, [role=button] button")).toHaveLength(0);

    // `selectedId === id` matches string ids, not a coerced NaN.
    const cards = document.querySelectorAll(".border-selected");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveTextContent("Item Two");

    // Clicking the first card selects with the verbatim string id, not
    // Number("uuid-1") === NaN (the string-id coercion regression).
    fireEvent.click(screen.getAllByText("Item One")[0]!);
    fireEvent.click(open[0]!);
    expect(mockSelect.mock.calls).toEqual([["uuid-1"], ["uuid-1"]]);
  });

  it("does not select rows that have no id", async () => {
    mockInspector.enabled = true;

    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = {
      ...cardGridData(),
      rows: [{ name: "No Id Item", status: "Active" }],
    };
    const descriptor = block("card_grid", "test-cards-noid", data);

    render(
      <I18nProvider>
        <CardGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // A card that cannot be selected is not a button at all (#206): it used
    // to be a focusable role=button that every key and click ignored.
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    fireEvent.click(screen.getAllByText("No Id Item")[0]);
    expect(mockSelect).not.toHaveBeenCalled();
  });

  it("translates the store card's status badge instead of showing the raw value", async () => {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = {
      columns: [{ key: "status", label: "Status" }],
      variant: "store" as const,
      // Lowercase, matching the raw value the PHP side actually sends
      // (ecommerce_store_interface::get_status()).
      rows: [{ id: 1, fullname: "Loja 1", provider_type: "woocommerce", status: "active" }],
    };
    const descriptor = block("card_grid", "test-store-status", data);

    render(
      <I18nProvider>
        <CardGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // Regression: StoreCard used to render {status} verbatim — the raw
    // lowercase server value ("active"), never translated. "Active" (the
    // dictionary label) only appears once the badge goes through t().
    expect(screen.queryByText("active")).not.toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });
});
