/**
 * What the person typed is never lost without a question: one test for each way
 * out of a form (middag-react#277). The transport is a small one that asks
 * `before` as a connector does; the back button is in tests/browser.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { UnsavedScope } from "@/base/context/UnsavedScope";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { NavErrorBoundary } from "@/base/partials/NavErrorBoundary";
import { EditablePanelProvider } from "@/base/shell/partials/EditablePanelProvider";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import type { FormPanelBlockData, FormSchemaNode } from "@/contracts/block-data";
import type { BlockDescriptor, PageContract } from "@/contracts/page-contract";
import { ContractPage } from "@/engine/ContractPage";
import { registerDefaults } from "@/engine/register-defaults";
import { I18nProvider } from "@/i18n/I18nProvider";
import { TEST_IDS } from "@/lib/test-ids";
import type { Transport, TransportEvents, TransportListener, VisitOptions } from "@/lib/transport";
import { Link, TransportProvider } from "@/lib/transport-react";
import type { UnsavedHolder } from "@/lib/unsaved";

import { serveForm } from "../helpers";

type Before = TransportListener<"before">;

let before: Set<Before>;
let outdated: Set<TransportListener<"outdated">>;
let arrived: Set<TransportListener<"arrived">>;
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
    const set = { before, outdated, arrived }[event as string] as Set<unknown> | undefined;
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
  outdated = new Set();
  arrived = new Set();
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
afterEach(async () => {
  cleanup();
  // A notice is closed one frame later, and that would close the one of the next test.
  await new Promise((done) => requestAnimationFrame(done));
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A notice is on the page before it is on the screen: it comes in little by little. */
const sees = (text: string | RegExp) => waitFor(() => expect(screen.getByText(text)).toBeVisible());

describe("another page after a save, with text in another form", () => {
  const named = (key: string, label: string) => ({
    ...formBlock({}),
    key,
    data: {
      ...(formBlock({}).data as object),
      meta: { submitLabel: `Save ${label}` },
      schema: [{ kind: "field", key, component: "text", props: { label } }],
    },
  });
  const two = () =>
    page(
      <>
        <FormPanelBlock block={named("a", "First") as never} />
        <FormPanelBlock block={named("b", "Second") as never} />
      </>,
    );
  /** The answer of the server, as a connector tells it. */
  const arrives = () => {
    const [go, stay] = [vi.fn(), vi.fn()];
    let goes = true;
    act(() => {
      goes = [...arrived].map((one) => one({ url: "/next", go, stay })).every((x) => x !== false);
    });
    return { go, stay, goes };
  };
  const saveFirst = async () => {
    fireEvent.click(screen.getByRole("button", { name: /^Save First/ }));
    await waitFor(() => expect(gone).toHaveLength(1));
  };

  it("asks for the other form, also when a block loads itself again before the answer", async () => {
    render(two());
    type("First", "x");
    await saveFirst();
    // Nothing but the text that is being saved.
    act(() => transport.reload({ only: ["part"] }));
    expect(arrives().goes).toBe(true);

    type("Second", "y");
    const { go, stay, goes } = arrives();
    expect(goes).toBe(false);
    expect(screen.getByText(/What you saved is saved/)).toBeInTheDocument();
    answer("Cancel");
    expect([go.mock.calls.length, stay.mock.calls.length]).toEqual([0, 1]);
    expect(question()).toBeNull();
    expect([valueOf("First"), valueOf("Second")]).toEqual(["x", "y"]);
  });

  it("does not ask again for a text that the person agreed to lose", async () => {
    render(two());
    type("Second", "y");
    act(() => transport.visit("/act", { method: "post" }));
    answer("Leave");
    expect(gone).toHaveLength(1);
    expect(arrives().goes).toBe(true);
    expect(question()).toBeNull();
  });

  it("does not leave a visit without an end when the form goes away", async () => {
    const { rerender } = render(two());
    type("Second", "y");
    await act(async () => {});
    const { go, stay } = arrives();
    rerender(page(null));
    expect([go.mock.calls.length, stay.mock.calls.length]).toEqual([0, 1]);
  });

  it("asks for the form that was saved too, when something else sent the visit", async () => {
    render(two());
    type("First", "x");
    await saveFirst();
    act(() => transport.visit("/act", { method: "post", only: ["part"] }));
    expect(arrives().goes).toBe(false);
  });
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
  it("tells the part around it too, such as a tab", async () => {
    const tab = new Set<UnsavedHolder>();
    render(
      page(
        <UnsavedScope.Provider value={[tab]}>
          <ContentDialog open title="Inside" onClose={vi.fn()} blocks={[formBlock({})]} />
        </UnsavedScope.Provider>,
      ),
    );
    await waitFor(() => screen.getByLabelText("Name"));
    type("Name", "x");
    await waitFor(() => expect(tab.size).toBe(1));
  });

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
  const open = async () => {
    fireEvent.click(screen.getByText("Open"));
    await screen.findByLabelText("Name");
  };
  const panel = async () => {
    serveForm({ title: "Edit", schema, values: { name: "Ana", city: "" } });
    render(
      page(
        <EditablePanelProvider config={{ endpoint: "/p" }}>
          <Opener />
          <InlineEditablePanel />
        </EditablePanelProvider>,
      ),
    );
    await open();
  };
  const isOpen = () => screen.queryByRole("dialog", { name: "Edit", hidden: true }) !== null;

  it.each([
    ["the X", () => fireEvent.click(screen.getByRole("button", { name: "Close panel" }))],
    ["its cancel button", () => fireEvent.click(screen.getByRole("button", { name: "Cancel" }))],
    ["a click outside", () => fireEvent.click(document.querySelector(".bg-black\\/40")!)],
    ["Esc", () => fireEvent.keyDown(document.body, { key: "Escape" })],
  ])(
    "asks before %s closes it, and opens again without what was given up",
    async (_name, close) => {
      await panel();
      close();
      expect(isOpen()).toBe(false);

      await open();
      type("Name", "Bia");
      close();
      expect(question()).toBeVisible();
      answer("Cancel");
      expect(isOpen()).toBe(true);
      expect(valueOf("Name")).toBe("Bia");

      close();
      answer("Leave");
      expect(isOpen()).toBe(false);
      await open();
      expect(valueOf("Name")).toBe("Ana");
    },
  );

  it("asks before a link, not before its own save, and says why a save was refused", async () => {
    await panel();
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

  it("closes when the browser leaves for the answer to its save", async () => {
    await panel();
    type("Name", "Bia");
    const { onAccepted } = await save();
    expect(closeThePage()).toBe(true);
    onAccepted?.();
    expect(closeThePage()).toBe(false);
    expect(isOpen()).toBe(false);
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

  it("counts what was sent as saved at once, when the browser leaves for the answer", async () => {
    render(form({ name: "Ana", city: "Rio" }));
    type("Name", "Bia");
    const { onAccepted, onFinish } = await save();
    onAccepted?.();
    expect(closeThePage()).toBe(false);
    act(() => onFinish?.());
    expect([valueOf("Name"), closeThePage()]).toEqual(["Bia", false]);

    // The person stayed: another change is another text.
    type("Name", "Caio");
    expect(closeThePage()).toBe(true);
    type("Name", "Bia");
    expect(closeThePage()).toBe(false);
  });

  it("still asks for what was typed after that save was sent", async () => {
    render(form({ name: "Ana", city: "Rio" }));
    type("Name", "Bia");
    const { onAccepted } = await save();
    type("City", "Natal");
    onAccepted?.();
    expect(closeThePage()).toBe(true);
    type("City", "Rio");
    expect(closeThePage()).toBe(false);
  });

  it("keeps the error of a field that keeps what was typed, and drops the others", async () => {
    const { rerender } = render(form({ name: "Ana", city: "Rio" }));
    type("Name", "Bia");
    const { onError, onFinish } = await save();
    act(() => {
      onError?.({ name: "TAKEN" });
      onFinish?.();
    });
    rerender(form({ name: "Ana", city: "Natal" }));
    expect([valueOf("Name"), valueOf("City")]).toEqual(["Bia", "Natal"]);
    expect(screen.getByText("TAKEN")).toBeVisible();

    // Nothing typed is left, so the error is about nothing.
    type("Name", "Ana");
    act(() => onError?.({ name: "TAKEN" }));
    rerender(form({ name: "Eva", city: "Natal" }));
    expect(valueOf("Name")).toBe("Eva");
    expect(screen.queryByText("TAKEN")).toBeNull();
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
    await sees("TAKEN");
    expect(valueOf("Name")).toBe("Bia");
    expect(closeThePage()).toBe(true);
  });
});

describe("a new version", () => {
  const reload = vi.fn();
  const realLocation = window.location;

  beforeEach(() => {
    reload.mockReset();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        href: realLocation.href,
        origin: realLocation.origin,
        pathname: "/",
        search: "",
        reload,
      },
    });
  });
  afterEach(() => {
    Object.defineProperty(window, "location", { configurable: true, value: realLocation });
  });

  const NOTICE = /There is a new version of this page/;
  const contract = (version: string, blocks = [formBlock({ name: "Ana" })]) =>
    ({
      version,
      shell: "immersive",
      page: { key: "p", title: "Page" },
      layout: { template: "stack", regions: { content: blocks } },
    }) as unknown as PageContract;
  const show = (received: PageContract) => page(<ContractPage contract={received} />, received);

  it("k08: loads the page again once, and then tells the person", () => {
    render(show(contract("9")));
    expect(reload).toHaveBeenCalledTimes(1);
    cleanup();

    render(show(contract("9")));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This page changed and could not be opened",
    );
  });

  it("k09: waits while something is typed, with a notice that stays", async () => {
    const { rerender } = render(show(contract("2")));
    await screen.findByLabelText("Name");
    type("Name", "Bia");
    await act(async () => {});

    rerender(show(contract("9", [])));
    await sees(NOTICE);
    expect(valueOf("Name")).toBe("Bia");
    expect(reload).not.toHaveBeenCalled();

    // The person decides. The browser asks about the text by itself.
    fireEvent.click(screen.getByRole("button", { name: "Load again" }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByText(NOTICE)).toBeVisible();
    expect(closeThePage()).toBe(true);

    type("Name", "Ana");
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(2));
  });

  it("holds the full load that the server asked for, and does it when the text is undone", async () => {
    render(show(contract("2")));
    await screen.findByLabelText("Name");
    const tell = () => [...outdated].map((listener) => listener({ method: "get", partial: true }));
    expect(tell()).toEqual([]);

    type("Name", "Bia");
    await act(async () => expect(tell()).toEqual([false]));
    await act(async () => expect(tell()).toEqual([false]));
    expect(await screen.findAllByText(NOTICE)).toHaveLength(1);

    type("Name", "Ana");
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(tell()).toEqual([]);
  });

  it("does not load this page again in the place of the one a save opened", async () => {
    render(show(contract("2")));
    await screen.findByLabelText("Name");
    type("Name", "Bia");
    const { onAccepted } = await save();
    await act(async () =>
      outdated.forEach((listener) => listener({ method: "get", partial: true })),
    );
    await act(async () => onAccepted?.());
    expect(reload).not.toHaveBeenCalled();

    // The browser did not leave, and the person goes on.
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("lets the visit that was agreed on load the page, and nothing else", async () => {
    render(show(contract("2")));
    await screen.findByLabelText("Name");
    type("Name", "Bia");
    fireEvent.click(screen.getByText("Other"));
    answer("Leave");
    const hear = (partial: boolean) =>
      [...outdated].map((listener) => listener({ method: "get", partial }));
    await act(async () => expect(hear(false)).toEqual([undefined]));
    await act(async () => expect(hear(true)).toEqual([false]));
    await sees(NOTICE);
  });

  it("goes on saying that nobody knows if a save arrived", async () => {
    render(show(contract("2")));
    await screen.findByLabelText("Name");
    type("Name", "Bia");
    const tell = (method: "get" | "post") =>
      act(async () =>
        outdated.forEach((listener) => listener({ method, partial: method === "get" })),
      );
    await tell("post");
    await tell("get");
    await sees(/we do not know if the save arrived/);
    expect(screen.queryByText(NOTICE)).toBeNull();

    // Another notice, after this one went away, says only what it knows.
    type("Name", "Ana");
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText(/we do not know if/)).toBeNull());
    type("Name", "Bia");
    await act(async () => {});
    await tell("get");
    await sees(NOTICE);
  });

  describe("when a file of the page is gone", () => {
    const missing = (name: string): never => {
      throw new TypeError(`Failed to fetch dynamically imported module: https://x/${name}.js`);
    };
    const Gone = ({ name }: { name: string }) => missing(name);
    const part = (name: string) => (
      <NavErrorBoundary>
        <Gone name={name} />
      </NavErrorBoundary>
    );
    beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

    it("loads the page again once for each file", () => {
      render(page(part("a-1")));
      expect(reload).toHaveBeenCalledTimes(1);
      cleanup();
      render(
        page(
          <>
            {part("a-1")}
            {part("b-1")}
          </>,
        ),
      );
      expect(reload).toHaveBeenCalledTimes(2);
      cleanup();
      render(
        page(
          <>
            {part("b-1")}
            {part("a-1")}
          </>,
        ),
      );
      expect(reload).toHaveBeenCalledTimes(2);
    });

    it("does not with no network, nor for another error", () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      render(page(part("a-1")));
      vi.restoreAllMocks();
      const Broken = (): never => {
        throw new Error("boom");
      };
      render(page(<NavErrorBoundary children={<Broken />} />));
      expect(reload).not.toHaveBeenCalled();
    });

    it("waits while something is typed", async () => {
      const both = (name: string | null) =>
        page(
          <>
            <FormPanelBlock block={formBlock({ name: "Ana" }) as never} />
            {name && part(name)}
          </>,
        );
      const { rerender } = render(both(null));
      type("Name", "Bia");
      rerender(both("a-1"));
      await act(async () => {});
      expect(reload).not.toHaveBeenCalled();
      expect(valueOf("Name")).toBe("Bia");
      type("Name", "Ana");
      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    });
  });
});
