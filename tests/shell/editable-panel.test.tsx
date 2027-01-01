/**
 * InlineEditablePanel — the free editable-panel primitive's renderer.
 *
 * Drives the renderer through an injected EditablePanelContext value (the
 * provider's fetch/submit transport is exercised separately). Verifies the
 * descriptor's form renders, a valid save calls submit with the edited values,
 * and client-side validation blocks an invalid save.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import type {
  EditablePanelContextValue,
  EditablePanelDescriptor,
} from "@/base/context/EditablePanelContext";
import type { FormSchemaNode } from "@/contracts/block-data";

import { serveForm } from "../helpers";

const schema: FormSchemaNode[] = [
  {
    kind: "field",
    key: "fullname",
    component: "text",
    props: { label: "Form name", required: true },
  },
  {
    kind: "field",
    key: "status",
    component: "select",
    props: {
      label: "Status",
      options: [
        { value: "draft", label: "Draft" },
        { value: "published", label: "Published" },
      ],
    },
  },
];

const descriptor = (values: Record<string, unknown>): EditablePanelDescriptor => ({
  title: "Enrolment form",
  subtitle: "Settings",
  submitLabel: "Save",
  schema,
  values,
});

async function renderPanel(
  overrides: Partial<EditablePanelContextValue>,
  headingLevel?: 2 | 3 | 4 | 5 | 6,
) {
  const { EditablePanelContext } = await import("@/base/context/EditablePanelContext");
  const { InlineEditablePanel } = await import("@/base/shell/partials/InlineEditablePanel");
  const { I18nProvider } = await import("@/i18n/I18nProvider");

  const ctx: EditablePanelContextValue = {
    selectedId: "form-1",
    selectedType: null,
    open: vi.fn(),
    close: vi.fn(),
    enabled: true,
    isOpen: true,
    descriptor: descriptor({ fullname: "Enrolment form", status: "published" }),
    loading: false,
    saving: false,
    submit: vi.fn(),
    width: 440,
    ...overrides,
  };

  render(
    <I18nProvider>
      <EditablePanelContext.Provider value={ctx}>
        <InlineEditablePanel headingLevel={headingLevel} />
      </EditablePanelContext.Provider>
    </I18nProvider>,
  );

  return ctx;
}

describe("InlineEditablePanel", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("says why the server refused the save, by the field and above the form", async () => {
    await renderPanel({ errors: { fullname: "TAKEN", _: "CLOSED" } });
    expect(screen.getByText("TAKEN").id).toBe(
      screen.getByLabelText(/Form name/).getAttribute("aria-describedby"),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("CLOSED");
  });

  it("renders schema headers under the h2 of the panel, or at the requested level", async () => {
    const withHeader = (values: Record<string, unknown>): EditablePanelDescriptor => ({
      ...descriptor(values),
      schema: [{ kind: "header", label: "Details" }, ...schema],
    });
    await renderPanel({ descriptor: withHeader({}) });
    expect(screen.getByRole("dialog")).toContainElement(screen.getByRole("heading", { level: 2 }));
    expect(screen.getByRole("heading", { level: 3, name: "Details" })).toBeDefined();
    cleanup();

    await renderPanel({ descriptor: withHeader({}) }, 4);
    expect(screen.getByRole("heading", { level: 4, name: "Details" })).toBeDefined();
    expect(screen.queryByRole("heading", { level: 3, name: "Details" })).toBeNull();
  });

  it("renders nothing when the context is disabled", async () => {
    await renderPanel({ enabled: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders nothing when it is not open", async () => {
    await renderPanel({ isOpen: false });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // Being open and having a selection are no longer the same thing: a panel
  // opened as a fixed resource has no row behind it.
  it("renders with no row selected, for a fixed resource", async () => {
    await renderPanel({ selectedId: null });
    expect(screen.getByRole("dialog")).toBeDefined();
  });

  it("renders the descriptor's title and fields", async () => {
    await renderPanel({});
    expect(screen.getByRole("dialog")).toBeDefined();
    expect(screen.getByText("Enrolment form")).toBeDefined();
    expect(screen.getByText("Form name")).toBeDefined();
    expect(screen.getByText("Status")).toBeDefined();
  });

  it("submits the (validated) values on save", async () => {
    const ctx = await renderPanel({});
    fireEvent.click(screen.getByText("Save"));
    expect(ctx.submit).toHaveBeenCalledTimes(1);
    expect(ctx.submit).toHaveBeenCalledWith(
      expect.objectContaining({ fullname: "Enrolment form", status: "published" }),
    );
  });

  it("blocks save and does not submit when a required field is empty", async () => {
    const ctx = await renderPanel({
      descriptor: descriptor({ fullname: "", status: "draft" }),
    });
    fireEvent.click(screen.getByText("Save"));
    expect(ctx.submit).not.toHaveBeenCalled();
  });

  it("uses the page drawer width when the action asks no size", async () => {
    await renderPanel({});
    expect(screen.getByRole("dialog").style.width).toBe("440px");
  });

  it("lets the action size prevail over the page drawer width", async () => {
    await renderPanel({ size: "lg" });
    expect(screen.getByRole("dialog").style.width).toBe("var(--drawer-width-lg, 640px)");
  });

  it("opens a full-size panel across the viewport", async () => {
    await renderPanel({ size: "full" });
    expect(screen.getByRole("dialog").style.width).toBe("var(--drawer-width-full, 100vw)");
  });

  it("falls back to the page drawer width for an unknown size", async () => {
    await renderPanel({ size: "gigantic" });
    expect(screen.getByRole("dialog").style.width).toBe("440px");
  });
});

describe("EditablePanelProvider size", () => {
  beforeEach(() => {
    serveForm(descriptor({ fullname: "x", status: "draft" }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it("carries the size given on open to the rendered drawer", async () => {
    const { EditablePanelProvider } = await import("@/base/shell/partials/EditablePanelProvider");
    const { useEditablePanel } = await import("@/base/context/EditablePanelContext");
    const { InlineEditablePanel } = await import("@/base/shell/partials/InlineEditablePanel");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    function Opener() {
      const { open } = useEditablePanel();
      return (
        <button type="button" onClick={() => open({ id: "form-1" }, { size: "sm" })}>
          open
        </button>
      );
    }

    render(
      <I18nProvider>
        <EditablePanelProvider config={{ endpoint: "/forms/{id}", width: 500 }}>
          <Opener />
          <InlineEditablePanel />
        </EditablePanelProvider>
      </I18nProvider>,
    );

    fireEvent.click(screen.getByText("open"));
    await screen.findByText("Enrolment form");
    expect(screen.getByRole("dialog").style.width).toBe("var(--drawer-width-sm, 384px)");
  });
});

describe("InlineEditablePanel manual resize", () => {
  beforeEach(() => {
    serveForm(descriptor({ fullname: "x", status: "draft" }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  async function renderWithOpeners() {
    const { EditablePanelProvider } = await import("@/base/shell/partials/EditablePanelProvider");
    const { useEditablePanel } = await import("@/base/context/EditablePanelContext");
    const { InlineEditablePanel } = await import("@/base/shell/partials/InlineEditablePanel");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    function Openers() {
      const { open, close } = useEditablePanel();
      return (
        <>
          <button type="button" onClick={() => open({ id: "form-1" })}>
            open-default
          </button>
          <button type="button" onClick={() => open({ id: "form-1" }, { size: "lg" })}>
            open-lg
          </button>
          <button type="button" onClick={() => open({ id: "form-1" }, { size: "xl" })}>
            open-xl
          </button>
          <button type="button" onClick={close}>
            close-panel
          </button>
        </>
      );
    }

    render(
      <I18nProvider>
        <EditablePanelProvider config={{ endpoint: "/forms/{id}", width: 440 }}>
          <Openers />
          <InlineEditablePanel />
        </EditablePanelProvider>
      </I18nProvider>,
    );
  }

  /** Drags the drawer's resize handle by `dx` pixels (negative widens it). */
  function drag(dx: number) {
    const handle = screen.getByRole("dialog").querySelector(".cursor-col-resize");
    if (!handle) throw new Error("resize handle not found");
    fireEvent.pointerDown(handle, { clientX: 1000 });
    fireEvent(window, new MouseEvent("pointermove", { clientX: 1000 + dx }));
    fireEvent(window, new MouseEvent("pointerup"));
  }

  it("keeps a manual width while the panel stays open", async () => {
    await renderWithOpeners();
    fireEvent.click(screen.getByText("open-default"));
    await screen.findByText("Enrolment form");
    drag(-100);
    expect(screen.getByRole("dialog").style.width).toBe("540px");
  });

  it("lets the size of a later opening prevail over an earlier manual width", async () => {
    await renderWithOpeners();
    fireEvent.click(screen.getByText("open-default"));
    await screen.findByText("Enrolment form");
    drag(-100);
    expect(screen.getByRole("dialog").style.width).toBe("540px");

    fireEvent.click(screen.getByText("close-panel"));
    fireEvent.click(screen.getByText("open-lg"));
    await screen.findByText("Enrolment form");
    expect(screen.getByRole("dialog").style.width).toBe("var(--drawer-width-lg, 640px)");
  });

  it("does not snap an xl drawer down to the default maximum on drag", async () => {
    await renderWithOpeners();
    fireEvent.click(screen.getByText("open-xl"));
    await screen.findByText("Enrolment form");
    expect(screen.getByRole("dialog").style.width).toBe("var(--drawer-width-xl, 800px)");
    drag(-10);
    expect(screen.getByRole("dialog").style.width).toBe("800px");
    drag(20);
    expect(screen.getByRole("dialog").style.width).toBe("780px");
  });
});
