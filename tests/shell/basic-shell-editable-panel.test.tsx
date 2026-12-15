/**
 * BasicShell mounts the editable panel when the page props carry
 * `editablePanel`: opening a record (what a dense_table `panel` row action
 * does) loads the descriptor from `endpoint` with the record id and submits
 * with `submitMethod` to `submitEndpoint ?? endpoint`. Without the prop, no
 * provider is mounted, the panel is disabled and no drawer renders.
 */

import type { ReactElement } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { BasicShell } from "@/base/shell/BasicShell";
import { useEditablePanel } from "@/base/shell/partials/EditablePanelContext";
import { I18nProvider } from "@/i18n/I18nProvider";

import { mockRouter, mockUsePage } from "../setup";

function OpenRecord(): ReactElement {
  const { enabled, open } = useEditablePanel();
  return (
    <button type="button" data-enabled={String(enabled)} onClick={() => open(7)}>
      edit record
    </button>
  );
}

function renderShell(extra: Record<string, unknown>) {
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
      <BasicShell>
        <OpenRecord />
      </BasicShell>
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

  it("mounts no provider and renders no drawer without editablePanel", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    renderShell({});

    const trigger = screen.getByRole("button", { name: "edit record" });
    expect(trigger).toHaveAttribute("data-enabled", "false");
    fireEvent.click(trigger);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Enrolment form")).toBeNull();
    expect(document.querySelector("[data-slot='editable-panel']")).toBeNull();
  });
});
