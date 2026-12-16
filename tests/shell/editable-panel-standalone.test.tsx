/**
 * The editable panel opens without a selected row.
 *
 * Its visibility used to BE the selection: `selectedId !== null`. That is what
 * tied it to a table row, and it left the inline `descriptor` of the config —
 * a source that needs no id at all — unreachable, because nothing could open
 * the panel without supplying one.
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import {
  useEditablePanel,
  type EditablePanelConfig,
  type EditablePanelDescriptor,
} from "@/base/shell/partials/EditablePanelContext";
import { EditablePanelProvider } from "@/base/shell/partials/EditablePanelProvider";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import { I18nProvider } from "@/i18n/I18nProvider";

import { mockRouter } from "../setup";

const DESCRIPTOR: EditablePanelDescriptor = {
  title: "Edit settings",
  schema: [{ kind: "field" as const, key: "name", component: "text", props: { label: "Name" } }],
  values: { name: "Ada" },
};

function Opener() {
  const { open } = useEditablePanel();
  return (
    <button type="button" onClick={() => open(null)}>
      Open standalone
    </button>
  );
}

function renderWith(config: EditablePanelConfig) {
  render(
    <I18nProvider>
      <EditablePanelProvider config={config}>
        <Opener />
        <InlineEditablePanel />
      </EditablePanelProvider>
    </I18nProvider>,
  );
  fireEvent.click(screen.getByText("Open standalone"));
}

describe("the editable panel opened with no id", () => {
  afterEach(() => cleanup());

  it("shows the inline descriptor of the config", async () => {
    renderWith({ descriptor: DESCRIPTOR, submitEndpoint: "/settings" });

    expect(await screen.findByText("Edit settings")).toBeDefined();
  });

  it("stays shut when the config has no inline descriptor to show", () => {
    renderWith({ endpoint: "/items/{id}" });

    expect(screen.queryByText("Edit settings")).toBeNull();
  });
});

describe("saving a panel that was opened with no id", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockRouter.post.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  // `{id}` has nothing to interpolate, so posting would send the literal token
  // in the URL. The save is refused and says why instead.
  it("refuses to save when the endpoint still needs an id", async () => {
    renderWith({ descriptor: DESCRIPTOR, submitEndpoint: "/items/{id}" });

    fireEvent.click(await screen.findByRole("button", { name: /save/i }));

    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(mockRouter.post).not.toHaveBeenCalled();
  });

  it("saves when the endpoint needs no id", async () => {
    renderWith({ descriptor: DESCRIPTOR, submitEndpoint: "/settings" });

    fireEvent.click(await screen.findByRole("button", { name: /save/i }));

    await waitFor(() => expect(mockRouter.post).toHaveBeenCalled());
  });
});
