/**
 * A `modal` target opens the modal on every surface that draws actions, not
 * only in the action grid. The target carries the body, so there is nowhere
 * to navigate and the click used to do nothing.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import type { CardGridBlockData, DenseTableBlockData } from "@/contracts/block-data";

import { block, cardGridData, denseTableData, detailPanelData } from "../helpers";

const MODAL_TARGET = {
  kind: "modal" as const,
  title: "Terms of use",
  blocks: [{ type: "markdown_panel", key: "body", data: { content: "Be excellent." } }],
};

function modalAction(id: string, label: string) {
  return { id, label, intent: "secondary" as const, target: MODAL_TARGET };
}

async function providers() {
  const { I18nProvider } = await import("@/i18n/I18nProvider");
  return I18nProvider;
}

describe("a dense table row action with a modal target", () => {
  afterEach(() => cleanup());

  it("opens the modal", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const I18nProvider = await providers();
    const data = { ...denseTableData(), rowActions: [modalAction("terms", "Terms")] };
    render(
      <I18nProvider>
        <DenseTableBlock
          block={block("dense_table", "t", data as unknown as DenseTableBlockData)}
        />
      </I18nProvider>,
    );

    fireEvent.click(screen.getAllByTestId("row-action-terms")[0]);

    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(screen.getByText("Terms of use")).toBeDefined();
  });
});

describe("a detail panel section action with a modal target", () => {
  afterEach(() => cleanup());

  it("opens the modal", async () => {
    const { DetailPanelBlock } = await import("@/base/blocks/DetailPanelBlock");
    const I18nProvider = await providers();
    const base = detailPanelData();
    const data = {
      ...base,
      sections: [{ ...base.sections[0], actions: [modalAction("terms", "Terms")] }],
    };
    render(
      <I18nProvider>
        <DetailPanelBlock block={block("detail_panel", "d", data)} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByText("Terms"));

    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(screen.getByText("Terms of use")).toBeDefined();
  });
});

describe("a card grid row action with a modal target", () => {
  afterEach(() => cleanup());

  it("opens the modal", async () => {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const I18nProvider = await providers();
    const data = { ...cardGridData(), rowActions: [modalAction("terms", "Terms")] };
    render(
      <I18nProvider>
        <CardGridBlock block={block("card_grid", "c", data as unknown as CardGridBlockData)} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Terms" })[0]);

    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(screen.getByText("Terms of use")).toBeDefined();
  });
});
