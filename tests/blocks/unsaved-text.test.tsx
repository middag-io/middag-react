/**
 * What the person typed is never lost without a question: one test for each way
 * out of a form (middag-react#277). The transport is a small one that asks
 * `before` as a connector does; the back button is in tests/browser.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { EditablePanelProvider } from "@/base/shell/partials/EditablePanelProvider";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import type { FormPanelBlockData, FormSchemaNode } from "@/contracts/block-data";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { registerDefaults } from "@/engine/register-defaults";
import { I18nProvider } from "@/i18n/I18nProvider";
import { TEST_IDS } from "@/lib/test-ids";
import type { Transport, TransportEvents, TransportListener, VisitOptions } from "@/lib/transport";
import { Link, TransportProvider } from "@/lib/transport-react";

type Before = TransportListener<"before">;

let before: Set<Before>;
/** The visits that nobody stopped. */
let gone: { url: string; options: VisitOptions }[];

const transport: Transport = {
  visit(url, options = {}) {
    const detail: TransportEvents["before"] = {
      url,
      method: options.method ?? "get",
      partial: options.only !== undefined,
      again: () => transport.visit(url, options),
    };
    const goes = [...before].map((listener) => listener(detail)).every((said) => said !== false);
    if (goes) gone.push({ url, options });
  },
  reload: (options) => transport.visit("/here", { only: [], ...options }),
  on(event, listener) {
    const set = { before }[event as string] as Set<unknown> | undefined;
    set?.add(listener);
    return () => void set?.delete(listener);
  },
};

const schema: FormSchemaNode[] = [
  { kind: "field", key: "name", component: "text", props: { label: "Name" } },
  { kind: "field", key: "city", component: "text", props: { label: "City" } },
];

const formBlock = (
  values: Record<string, unknown>,
  errors: FormPanelBlockData["errors"] = {},
): BlockDescriptor =>
  ({
    type: "form_panel",
    key: "form",
    data: {
      action: "/save",
      method: "post",
      schema,
      values,
      errors,
      meta: { cancelHref: "/list" },
    },
  }) as unknown as BlockDescriptor;

const page = (children: React.ReactNode, contract?: unknown) => (
  <TransportProvider
    transport={transport}
    page={{
      props: { locale: "en", theme: { strings: {} }, flash: {}, auth: null, contract },
      url: "/here",
    }}
  >
    <I18nProvider>
      <Link href="/other">Other</Link>
      {children}
    </I18nProvider>
  </TransportProvider>
);

const form = (values: Record<string, unknown>, errors?: FormPanelBlockData["errors"]) =>
  page(<FormPanelBlock block={formBlock(values, errors) as never} />);

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const valueOf = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value;
const question = () => screen.queryByRole("dialog", { name: "Unsaved changes" });
const answer = (name: "Cancel" | "Leave") => {
  const ids = { Cancel: TEST_IDS.confirmDialogCancel, Leave: TEST_IDS.confirmDialogConfirm };
  const button = screen.getByTestId(ids[name]);
  fireEvent.pointerDown(button);
  fireEvent.click(button);
};
const save = async () => {
  fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
  await waitFor(() => expect(gone).toHaveLength(1));
  return gone.pop()!.options;
};
const closeThePage = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  before = new Set();
  gone = [];
  window.sessionStorage.clear();
  // An answer of the test before holds until the person does something.
  fireEvent.pointerDown(document.body);
  registerDefaults();
  // jsdom has none, and the toasts ask it.
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("leaving with something typed", () => {
  it("asks before a link, stays with the text, and then goes to the same address", () => {
    render(form({ name: "Ana" }));
    type("Name", "Bia");
    fireEvent.click(screen.getByText("Other"));
    expect(question()).toBeVisible();
    expect(gone).toEqual([]);

    answer("Cancel");
    expect(question()).toBeNull();
    expect(valueOf("Name")).toBe("Bia");

    fireEvent.click(screen.getByText("Other"));
    answer("Leave");
    expect(gone.map(({ url }) => url)).toEqual(["/other"]);
    // The browser does not ask again when the answer is a full load.
    expect(closeThePage()).toBe(false);
  });

  it("asks again when the visit that was agreed on did not leave", () => {
    render(form({}));
    type("Name", "Bia");
    fireEvent.click(screen.getByText("Other"));
    answer("Leave");
    fireEvent.pointerDown(document.body);
    expect(closeThePage()).toBe(true);
    fireEvent.click(screen.getByText("Other"));
    expect(question()).toBeVisible();
  });

  it("does not ask with nothing typed, or with what was typed undone", () => {
    render(form({ name: "Ana" }));
    fireEvent.click(screen.getByText("Other"));
    type("Name", "Bia");
    type("Name", "Ana");
    fireEvent.click(screen.getByText("Other"));
    expect(question()).toBeNull();
    expect(closeThePage()).toBe(false);
    expect(gone).toHaveLength(2);
  });

  it("does not ask before a part of the page, and asks before a visit that sends", () => {
    render(form({}));
    type("Name", "Bia");
    act(() => transport.visit("/here", { only: ["part"] }));
    expect(question()).toBeNull();
    act(() => transport.visit("/other", { method: "delete" }));
    expect(question()).toBeVisible();
    expect(gone).toHaveLength(1);
  });

  it("asks when the page closes and when the form is cancelled", () => {
    render(form({}));
    type("Name", "Bia");
    expect(closeThePage()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(question()).toBeVisible();
    answer("Leave");
    expect(gone.map(({ url }) => url)).toEqual(["/list"]);
  });

  it("asks once for two forms", () => {
    render(
      page(
        <>
          <FormPanelBlock block={formBlock({}) as never} />
          <FormPanelBlock block={formBlock({}) as never} />
        </>,
      ),
    );
    for (const input of screen.getAllByLabelText("Name")) {
      fireEvent.change(input, { target: { value: "Bia" } });
    }
    fireEvent.click(screen.getByText("Other"));
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    answer("Leave");
    expect(gone).toHaveLength(1);
  });
});

describe("a dialog with a form", () => {
  it("asks before it closes, and only for a form inside", () => {
    const close = vi.fn();
    const { rerender } = render(
      page(
        <ContentDialog open title="Edit" onClose={close} blocks={[formBlock({ name: "Ana" })]} />,
      ),
    );
    return waitFor(() => screen.getByLabelText("Name")).then(() => {
      type("Name", "Bia");
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(question()).toBeVisible();
      expect(close).not.toHaveBeenCalled();
      answer("Leave");
      expect(close).toHaveBeenCalledTimes(1);

      rerender(
        page(
          <>
            <FormPanelBlock block={formBlock({}) as never} />
            <ContentDialog open title="Guide" onClose={close} blocks={[]} />
          </>,
        ),
      );
      fireEvent.change(screen.getByLabelText("Name", { selector: "input" }), {
        target: { value: "Bia" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(question()).toBeNull();
      expect(close).toHaveBeenCalledTimes(2);
    });
  });
});

describe("the side panel", () => {
  function Opener() {
    const { open } = useEditablePanel();
    return <button onClick={() => open(null)}>Open</button>;
  }
  const panel = () => {
    render(
      page(
        <EditablePanelProvider
          config={{
            descriptor: { title: "Edit", schema, values: { name: "Ana", city: "" } },
            endpoint: "/p",
          }}
        >
          <Opener />
          <InlineEditablePanel />
        </EditablePanelProvider>,
      ),
    );
    fireEvent.click(screen.getByText("Open"));
  };
  const isOpen = () => screen.queryByRole("dialog", { name: "Edit", hidden: true }) !== null;

  it.each([
    ["the X", () => fireEvent.click(screen.getByRole("button", { name: "Close panel" }))],
    ["its cancel button", () => fireEvent.click(screen.getByRole("button", { name: "Cancel" }))],
    ["a click outside", () => fireEvent.click(document.querySelector(".bg-black\\/40")!)],
    ["Esc", () => fireEvent.keyDown(document.body, { key: "Escape" })],
  ])("asks before %s closes it, and opens again without what was given up", (_name, close) => {
    panel();
    close();
    expect(isOpen()).toBe(false);

    fireEvent.click(screen.getByText("Open"));
    type("Name", "Bia");
    close();
    expect(question()).toBeVisible();
    answer("Cancel");
    expect(isOpen()).toBe(true);
    expect(valueOf("Name")).toBe("Bia");

    close();
    answer("Leave");
    expect(isOpen()).toBe(false);
    fireEvent.click(screen.getByText("Open"));
    expect(valueOf("Name")).toBe("Ana");
  });

  it("asks before a link, not before its own save, and says why a save was refused", async () => {
    panel();
    type("Name", "Bia");
    fireEvent.click(screen.getByText("Other"));
    expect(question()).toBeVisible();
    answer("Cancel");

    const { onError, onFinish } = await save();
    expect(question()).toBeNull();
    act(() => {
      onError?.({ name: "TAKEN", _: "CLOSED" });
      onFinish?.();
    });
    expect(screen.getByText("TAKEN")).toBeVisible();
    expect(screen.getByText("CLOSED")).toBeVisible();
    expect(valueOf("Name")).toBe("Bia");
  });
});

describe("new values from the server", () => {
  it("keeps what was typed and takes the others", () => {
    const { rerender } = render(form({ name: "Ana", city: "Rio" }));
    type("Name", "Bia");
    rerender(form({ name: "Eva", city: "Natal" }));
    expect([valueOf("Name"), valueOf("City")]).toEqual(["Bia", "Natal"]);
    expect(closeThePage()).toBe(true);

    // What the server has now is what "nothing typed" means.
    type("Name", "Eva");
    expect(closeThePage()).toBe(false);
  });

  it("changes nothing in the field that has the cursor until the person leaves it", () => {
    const { rerender } = render(form({ name: "Ana", city: "Rio" }));
    act(() => screen.getByLabelText("Name").focus());
    rerender(form({ name: "Eva", city: "Natal" }));
    expect([valueOf("Name"), valueOf("City")]).toEqual(["Ana", "Natal"]);
    expect(closeThePage()).toBe(false);
    act(() => screen.getByLabelText("City").focus());
    expect(valueOf("Name")).toBe("Eva");
    expect(closeThePage()).toBe(false);

    // Typed after the value came: the text stays, and it is still not saved.
    rerender(form({ name: "Eva", city: "Recife" }));
    type("City", "Olinda");
    act(() => screen.getByLabelText("Name").focus());
    expect(valueOf("City")).toBe("Olinda");
    type("City", "Recife");
    expect(closeThePage()).toBe(false);
  });

  it("takes all of them after a save, also when they are the ones of before", async () => {
    render(form({ name: "Ana" }));
    type("Name", "ana ");
    const { onSuccess, onFinish } = await save();
    expect(question()).toBeNull();
    act(() => {
      onSuccess?.();
      onFinish?.();
    });
    await waitFor(() => expect(valueOf("Name")).toBe("Ana"));
    expect(closeThePage()).toBe(false);
  });

  it("keeps what was typed while the save was on its way", async () => {
    const { rerender } = render(form({ name: "Ana", city: "Rio" }));
    type("Name", "bia");
    const { onSuccess, onFinish } = await save();
    type("City", "Natal");
    act(() => {
      rerender(form({ name: "Bia", city: "Rio" }));
      onSuccess?.();
      onFinish?.();
    });
    await waitFor(() => expect(valueOf("Name")).toBe("Bia"));
    expect(valueOf("City")).toBe("Natal");
    expect(closeThePage()).toBe(true);
  });

  it("compares with the server again after a save that never arrived", async () => {
    const { rerender } = render(form({ name: "Ana" }));
    type("Name", "Bia");
    const { onFinish } = await save();
    act(() => onFinish?.());
    // Somebody else saved the same name.
    rerender(form({ name: "Bia" }));
    expect(closeThePage()).toBe(false);
  });

  it("still asks when the server refused the save and sent the text back", async () => {
    const { rerender } = render(form({ name: "Ana" }));
    type("Name", "Bia");
    const { onSuccess, onFinish } = await save();
    act(() => {
      rerender(form({ name: "Bia" }, { name: "TAKEN" }));
      // The page came with its errors, so for the transport it is a success.
      onSuccess?.();
      onFinish?.();
    });
    expect(await screen.findByText("TAKEN")).toBeVisible();
    expect(valueOf("Name")).toBe("Bia");
    expect(closeThePage()).toBe(true);
  });
});
