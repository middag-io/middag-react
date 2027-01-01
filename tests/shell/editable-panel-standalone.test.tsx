/**
 * The editable panel opens without a selected row.
 *
 * A fixed resource, such as the form that creates a record: the panel shows
 * with no selection, and loads its form from an `endpoint` with no `{id}`.
 */

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import {
  useEditablePanel,
  type EditablePanelConfig,
  type EditablePanelDescriptor,
} from "@/base/context/EditablePanelContext";
import { EditablePanelProvider } from "@/base/shell/partials/EditablePanelProvider";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import { I18nProvider } from "@/i18n/I18nProvider";

import { serveForm } from "../helpers";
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
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it("loads the form of the endpoint", async () => {
    const fetch = serveForm(DESCRIPTOR);

    renderWith({ endpoint: "/settings/form" });

    expect(await screen.findByText("Edit settings")).toBeDefined();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/settings/form"]);
  });

  // The page contract has no form inside the page: it is always the endpoint's.
  it("ignores a `descriptor` inside the page config, and asks the endpoint", async () => {
    const fetch = serveForm(DESCRIPTOR);

    renderWith({
      endpoint: "/settings/form",
      descriptor: { ...DESCRIPTOR, title: "Inside the page" },
    } as EditablePanelConfig);

    expect(await screen.findByText("Edit settings")).toBeDefined();
    expect(screen.queryByText("Inside the page")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("stays shut when the endpoint needs an id", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = serveForm(DESCRIPTOR);

    renderWith({ endpoint: "/items/{id}" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe("saving a panel that was opened with no id", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    mockRouter.post.mockClear();
    serveForm(DESCRIPTOR);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    cleanup();
  });

  // `{id}` has nothing to interpolate, so posting would send the literal token
  // in the URL. The save is refused and says why instead.
  it("refuses to save when the endpoint still needs an id", async () => {
    renderWith({ endpoint: "/settings/form", submitEndpoint: "/items/{id}" });

    fireEvent.click(await screen.findByRole("button", { name: /save/i }));

    await waitFor(() => expect(console.warn).toHaveBeenCalled());
    expect(mockRouter.post).not.toHaveBeenCalled();
  });

  it("saves when the endpoint needs no id", async () => {
    renderWith({ endpoint: "/settings/form", submitEndpoint: "/settings" });

    fireEvent.click(await screen.findByRole("button", { name: /save/i }));

    await waitFor(() => expect(mockRouter.post).toHaveBeenCalled());
  });
});
