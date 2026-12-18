/**
 * A card row action is drawn as an icon-only ghost button. With no icon it
 * drew nothing at all: an empty button the user cannot see, revealed only by
 * the tooltip on hover — the same defect #224 reported on the dense table.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { block, cardGridData } from "../helpers";

async function renderAction(icon?: string) {
  const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
  const { I18nProvider } = await import("@/i18n/I18nProvider");
  const data = {
    ...cardGridData(),
    rowActions: [
      {
        id: "close",
        label: "Close",
        intent: "secondary" as const,
        icon,
        target: { kind: "link" as const, href: "/i/{id}/close" },
      },
    ],
  };
  render(
    <I18nProvider>
      <CardGridBlock block={block("card_grid", "c", data)} />
    </I18nProvider>,
  );
  return screen.getAllByRole("button", { name: "Close" })[0];
}

describe("a card row action without an icon", () => {
  afterEach(() => cleanup());

  it("shows its label", async () => {
    expect((await renderAction()).textContent).toContain("Close");
  });

  it("still draws the icon alone when the action has one", async () => {
    const button = await renderAction("delete");
    expect(button.querySelector("svg")).not.toBeNull();
    expect(button.textContent).toBe("");
  });
});
