/**
 * BasicShell mounts the editable panel: opening a record (what a dense_table
 * `panel` row action does) loads the descriptor from `endpoint` with the
 * record id and submits with `submitMethod` to `submitEndpoint ?? endpoint`.
 *
 * Since UI-006 the provider is mounted whether or not the page carries an
 * `editablePanel` prop, because a `panel` action can carry its own URLs. With
 * no prop and no URLs on the action there is nothing to open: the opening is
 * refused, nothing is fetched and no drawer renders.
 */

import type { ReactElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { BasicShell } from "@/base/shell/BasicShell";
import { useEditablePanel } from "@/base/shell/partials/EditablePanelContext";
import { I18nProvider } from "@/i18n/I18nProvider";
import type { PanelSource } from "@/lib/actions/resolve-action-target";

import { mockRouter, mockUsePage } from "../setup";

function OpenRecord({ source }: { source?: PanelSource } = {}): ReactElement {
  const { enabled, open } = useEditablePanel();
  return (
    <button
      type="button"
      data-enabled={String(enabled)}
      onClick={() => open({ id: 7 }, { source })}
    >
      edit record
    </button>
  );
}

function OpenFixedResource({ source }: { source?: PanelSource } = {}): ReactElement {
  const { open } = useEditablePanel();
  return (
    <button type="button" onClick={() => open(null, { source })}>
      new record
    </button>
  );
}

function renderShell(extra: Record<string, unknown>, children?: ReactElement) {
  mockUsePage.mockReturnValue({
    props: {
      theme: { appearance: "light", strings: {} },
      flash: {},
      locale: "en",
      version: "0.0.0-test",
      scope: {},
      navigation: { tree: [], activeKey: "", footer: [] },
      ...extra,
    },
    url: "/forms",
  });

  return render(
    <I18nProvider>
      <BasicShell>{children ?? <OpenRecord />}</BasicShell>
    </I18nProvider>,
  );
}

describe("BasicShell editable panel", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    mockRouter.put.mockClear();
  });

  it("opens the drawer, loads the record from the endpoint and submits with the method", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "Enrolment form",
          submitLabel: "Save",
          schema: [
            { kind: "field", key: "fullname", component: "text", props: { label: "Form name" } },
          ],
          values: { fullname: "Enrolment form" },
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderShell({
      editablePanel: {
        endpoint: "/forms/{id}/panel",
        submitEndpoint: "/forms/{id}",
        submitMethod: "put",
        width: 480,
      },
    });

    const trigger = screen.getByRole("button", { name: "edit record" });
    expect(trigger).toHaveAttribute("data-enabled", "true");
    fireEvent.click(trigger);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/forms/7/panel");

    expect(await screen.findByText("Enrolment form")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mockRouter.put).toHaveBeenCalledTimes(1));
    expect(mockRouter.put.mock.calls[0]?.[0]).toBe("/forms/7");
    expect(mockRouter.put.mock.calls[0]?.[1]).toEqual({ fullname: "Enrolment form" });
  });

  it("refuses the opening and renders no drawer when neither the page nor the action has URLs", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderShell({});

    const trigger = screen.getByRole("button", { name: "edit record" });
    // The provider is mounted on every page now, because an action may carry
    // its own URLs. Enabled means "there is a panel to talk to", not "this
    // opening will work".
    expect(trigger).toHaveAttribute("data-enabled", "true");
    fireEvent.click(trigger);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Enrolment form")).toBeNull();
    expect(document.querySelector("[data-slot='editable-panel']")).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("carries no `endpoint`"));

    warn.mockRestore();
  });

  it("takes the URLs from the action when it carries them, and the width from the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "New form",
          submitLabel: "Save",
          schema: [
            { kind: "field", key: "fullname", component: "text", props: { label: "Form name" } },
          ],
          values: { fullname: "" },
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderShell(
      {
        editablePanel: {
          endpoint: "/forms/{id}/panel",
          submitEndpoint: "/forms/{id}",
          submitMethod: "put",
          width: 480,
        },
      },
      <OpenFixedResource
        source={{ endpoint: "/forms/new", submitEndpoint: "/forms", submitMethod: "post" }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "new record" }));

    // The page descriptor needs an id and this opening has none; the action's
    // URLs carry no `{id}`, so the fixed resource loads from them.
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/forms/new");

    expect(await screen.findByText("New form")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(mockRouter.post).toHaveBeenCalledTimes(1));
    expect(mockRouter.post.mock.calls[0]?.[0]).toBe("/forms");
  });

  it("refuses a fixed resource whose URL still needs an id, and sends nothing", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    renderShell(
      { editablePanel: { endpoint: "/forms/{id}/panel", submitEndpoint: "/forms/{id}" } },
      <OpenFixedResource />,
    );

    fireEvent.click(screen.getByRole("button", { name: "new record" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector("[data-slot='editable-panel']")).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("still"));

    warn.mockRestore();
  });

  /**
   * On a row surface the target's URLs go through `{field}` interpolation, and
   * a field the row does not carry leaves an empty string behind. Saving to ""
   * posts to the current page.
   */
  it("refuses to save to an empty URL and says which half is missing", () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          title: "T",
          submitLabel: "Save",
          schema: [{ kind: "field", key: "fullname", component: "text", props: { label: "N" } }],
          values: { fullname: "x" },
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockRouter.post.mockClear();

    renderShell({}, <OpenFixedResource source={{ endpoint: "/forms/new", submitEndpoint: "" }} />);

    fireEvent.click(screen.getByRole("button", { name: "new record" }));

    return waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument())
      .then(() => {
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(mockRouter.post).not.toHaveBeenCalled();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("no save URL"));
      })
      .finally(() => warn.mockRestore());
  });

  it("percent-encodes the record id it puts in the URL", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ title: "T", schema: [] }), {
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    function OpenAwkwardId(): ReactElement {
      const { open } = useEditablePanel();
      return (
        <button type="button" onClick={() => open({ id: "a b/c" })}>
          edit record
        </button>
      );
    }

    renderShell({ editablePanel: { endpoint: "/forms/{id}/panel" } }, <OpenAwkwardId />);

    fireEvent.click(screen.getByRole("button", { name: "edit record" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("/forms/a%20b%2Fc/panel");
  });
});
