/**
 * Keyboard and accessible names found by the accessibility audit (#206).
 *
 * Each case is a control that a keyboard or screen-reader user could reach but
 * not use or not identify: an icon-only button named only by `title` (never
 * shown to keyboard or touch users) or by nothing at all, a select whose label
 * was not tied to it, a dialog that left the focus on the body when it closed.
 */

import { useState } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { EntityPickerField } from "@/base/form/fields/EntityPickerField";
import { FileUploadField } from "@/base/form/fields/FileUploadField";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { FilterBar } from "@/base/partials/FilterBar";
import { LogViewer } from "@/base/partials/LogViewer";
import { ResizableSidebar } from "@/base/partials/ResizableSidebar";
import { EditablePanelProvider } from "@/base/shell/partials/EditablePanelProvider";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import { I18nProvider } from "@/i18n/I18nProvider";

import { serveForm } from "../helpers";

afterEach(() => cleanup());

describe("icon-only controls have a name", () => {
  it("names the log viewer's copy, download and close buttons", () => {
    render(
      <I18nProvider>
        <LogViewer
          lines={[]}
          filename="moodle.log"
          downloadUrl="/download"
          totalLines={0}
          hasMore={false}
          onClose={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: "Copy" })).not.toHaveAttribute("title");
    expect(screen.getByRole("link", { name: "Download" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("names the remove button of an uploaded file after the file", () => {
    render(
      <I18nProvider>
        <FileUploadField
          id="attachment"
          value={{ name: "resume.pdf", size: 2048, type: "application/pdf", id: "f1" }}
          onChange={vi.fn()}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: "Remove resume.pdf" })).toBeInTheDocument();
  });

  it("names the resize handle of the resizable sidebar", () => {
    render(
      <I18nProvider>
        <ResizableSidebar aside={<p>Aside</p>}>
          <p>Main</p>
        </ResizableSidebar>
      </I18nProvider>,
    );

    expect(screen.getByRole("separator", { name: "Resize panel" })).toBeInTheDocument();
  });

  it("names the entity picker's open and clear buttons", () => {
    render(
      <I18nProvider>
        <EntityPickerField
          id="owner"
          value="7"
          onChange={vi.fn()}
          options={[{ value: "7", label: "Maria Silva" }]}
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: "Show options" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear selection" })).toBeInTheDocument();
  });
});

describe("the filter bar", () => {
  const FILTERS = [
    {
      key: "status",
      label: "Status",
      type: "select" as const,
      options: [
        { value: "open", label: "Open" },
        { value: "closed", label: "Closed" },
      ],
    },
  ];

  it("interpolates the field label into the chip's remove button", () => {
    const onRemove = vi.fn();
    render(
      <I18nProvider>
        <FilterBar
          filters={FILTERS}
          applied={{ status: "open" }}
          onApply={vi.fn()}
          onRemove={onRemove}
          onClearAll={vi.fn()}
        />
      </I18nProvider>,
    );

    const remove = screen.getByRole("button", { name: "Remove filter Status" });
    expect(remove.getAttribute("aria-label")).not.toContain("{label}");
    fireEvent.click(remove);
    expect(onRemove).toHaveBeenCalledWith("status");
  });

  it("names the select inside the panel by its field label", () => {
    render(
      <I18nProvider>
        <FilterBar
          filters={FILTERS}
          applied={{}}
          onApply={vi.fn()}
          onRemove={vi.fn()}
          onClearAll={vi.fn()}
        />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole("button", { expanded: false }));

    expect(screen.getByRole("combobox", { name: /^Status/ })).toBeInTheDocument();
  });
});

describe("dialogs opened by state give the focus back", () => {
  function StateOpener({ kind }: { kind: "content" | "confirm" }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          About this list
        </button>
        {kind === "content" ? (
          <ContentDialog open={open} onClose={() => setOpen(false)} title="About" blocks={[]} />
        ) : (
          <ConfirmationDialog
            open={open}
            onClose={() => setOpen(false)}
            onConfirm={vi.fn()}
            title="Delete?"
            message="This cannot be undone."
          />
        )}
      </>
    );
  }

  it.each(["content", "confirm"] as const)(
    "%s dialog: Esc closes it and the focus returns to the opener",
    async (kind) => {
      render(
        <I18nProvider>
          <StateOpener kind={kind} />
        </I18nProvider>,
      );
      const opener = screen.getByRole("button", { name: "About this list" });
      opener.focus();
      fireEvent.click(opener);
      const dialog = await screen.findByRole("dialog");

      fireEvent.keyDown(dialog, { key: "Escape" });

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(opener));
    },
  );
});

describe("the inline editable panel", () => {
  function Opener() {
    const { open } = useEditablePanel();
    return (
      <button type="button" onClick={() => open(null)}>
        Quick add
      </button>
    );
  }

  afterEach(() => vi.unstubAllGlobals());

  it("takes the focus, is named by its title, closes on Esc and gives the focus back", async () => {
    serveForm({
      title: "Edit settings",
      schema: [{ kind: "field", key: "name", component: "text", props: { label: "Name" } }],
      values: { name: "Ada" },
    });
    render(
      <I18nProvider>
        <EditablePanelProvider config={{ endpoint: "/settings/form", submitEndpoint: "/settings" }}>
          <Opener />
          <InlineEditablePanel />
        </EditablePanelProvider>
      </I18nProvider>,
    );
    const opener = screen.getByRole("button", { name: "Quick add" });
    opener.focus();
    fireEvent.click(opener);

    const panel = await screen.findByRole("dialog", { name: "Edit settings" });
    await waitFor(() => expect(document.activeElement).toBe(panel));

    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
  });
});
