import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";
import "../lazy-fields";

import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function richtextField(props: Record<string, unknown> = {}): FieldDescriptor {
  return {
    key: "notes",
    kind: "field",
    component: "richtext",
    props: { label: "Notes", ...props },
  } as FieldDescriptor;
}

function ui(
  value: unknown,
  onChange = vi.fn(),
  props: Record<string, unknown> = {},
  error?: string,
) {
  return (
    <I18nProvider>
      <FormField field={richtextField(props)} value={value} onChange={onChange} error={error} />
    </I18nProvider>
  );
}

async function renderRichtext(value: unknown, props: Record<string, unknown> = {}, error?: string) {
  const onChange = vi.fn();
  const result = render(ui(value, onChange, props, error));
  const editor = await screen.findByRole("textbox", { name: /^Notes/ }, { timeout: 5000 });
  return { ...result, onChange, editor };
}

describe("richtext field", () => {
  it("loads lazily and shows the value without reporting a change", async () => {
    const { editor, onChange } = await renderRichtext("<p>Olá <strong>mundo</strong></p>");
    await waitFor(() => expect(editor.textContent).toBe("Olá mundo"));
    expect(editor.querySelector("strong, b")?.textContent).toBe("mundo");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("is a labelled multiline textbox wired to help and error text", async () => {
    const { editor } = await renderRichtext(
      "",
      { required: true, helpText: "Shown to learners" },
      "This field is required.",
    );
    expect(editor.getAttribute("contenteditable")).toBe("true");
    expect(editor.getAttribute("aria-multiline")).toBe("true");
    expect(editor.getAttribute("aria-invalid")).toBe("true");
    expect(editor.getAttribute("aria-required")).toBe("true");
    const ids = editor.getAttribute("aria-describedby")!.split(/\s+/);
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
      "This field is required.",
      "Shown to learners",
    ]);
  });

  it("offers a toolbar for the editor with toggle buttons", async () => {
    const { editor } = await renderRichtext("<p>text</p>");
    const toolbar = screen.getByRole("toolbar", { name: "Text formatting" });
    expect(toolbar.getAttribute("aria-controls")).toBe(editor.id);
    for (const name of ["Bold", "Italic", "Link", "Bulleted list", "Numbered list"]) {
      expect(screen.getByRole("button", { name }).getAttribute("aria-pressed")).toBe("false");
    }
  });

  it("presses the buttons that match the formatting at the caret", async () => {
    const { editor } = await renderRichtext(
      '<ul><li><strong>bold</strong> <a href="https://a.example">link</a></li></ul>',
    );
    await waitFor(() => expect(editor.querySelector("strong")).not.toBeNull());
    const text = editor.querySelector("strong")!.firstChild!;
    await act(async () => {
      editor.focus();
      window.getSelection()!.collapse(text, 2);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed")).toBe(
        "true",
      ),
    );
    expect(screen.getByRole("button", { name: "Bulleted list" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByRole("button", { name: "Italic" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("reports the edited value as sanitised HTML", async () => {
    const { editor, onChange } = await renderRichtext("<p>text</p>");
    await waitFor(() => expect(editor.textContent).toBe("text"));
    const text =
      editor.querySelector("p")!.firstChild!.firstChild ?? editor.querySelector("p")!.firstChild!;
    await act(async () => {
      editor.focus();
      window.getSelection()!.setBaseAndExtent(text, 0, text, 4);
      document.dispatchEvent(new Event("selectionchange"));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Bold" }));
    });
    await waitFor(() => expect(onChange).toHaveBeenCalledWith("<p><strong>text</strong></p>"));
  });

  it("locks the editor and hides the toolbar when read-only or disabled", async () => {
    for (const props of [{ readOnly: true }, { disabled: true }]) {
      const { editor } = await renderRichtext("<p>text</p>", props);
      await waitFor(() => expect(editor.getAttribute("contenteditable")).toBe("false"));
      expect(editor.getAttribute("aria-readonly")).toBe("true");
      expect(screen.queryByRole("toolbar")).toBeNull();
      cleanup();
    }
  });

  it("reloads a value replaced from outside", async () => {
    const onChange = vi.fn();
    const { rerender } = render(ui("<p>first</p>", onChange));
    const editor = await screen.findByRole("textbox", { name: /^Notes/ }, { timeout: 5000 });
    await waitFor(() => expect(editor.textContent).toBe("first"));

    rerender(ui("<p>second <em>value</em></p>", onChange));
    await waitFor(() => expect(editor.textContent).toBe("second value"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("never renders active content from the value", async () => {
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    const { editor } = await renderRichtext(
      '<p>safe</p><script>alert(1)</script><img src=x onerror="alert(1)">' +
        '<iframe src="https://evil.example"></iframe><svg><script>alert(1)</script></svg>' +
        '<a href="javascript:alert(1)">label</a>',
    );
    await waitFor(() => expect(editor.textContent).toContain("label"));
    const wrapper = screen.getByTestId("field-notes");
    expect(wrapper.querySelector("script, img, iframe")).toBeNull();
    // The toolbar icons are the only svg the field may hold.
    const svgs = Array.from(wrapper.querySelectorAll("svg"));
    expect(svgs.filter((svg) => !svg.closest('[role="toolbar"]'))).toEqual([]);
    expect(wrapper.querySelector('a[href^="javascript"]')).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });

  it("asks for a valid link target", async () => {
    await renderRichtext("<p>text</p>");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Link" }));
    });
    const input = await screen.findByLabelText("Link address");
    fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    });
    expect(
      screen.getByText("This address does not open here. Use an https one, or a path of this site"),
    ).toBeDefined();
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("refuses a link target that hides a protocol-relative URL", async () => {
    const { onChange, editor } = await renderRichtext("<p>text</p>");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Link" }));
    });
    const input = await screen.findByLabelText("Link address");
    fireEvent.change(input, { target: { value: "/\t/evil.example" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    });
    expect(
      screen.getByText("This address does not open here. Use an https one, or a path of this site"),
    ).toBeDefined();
    expect(editor.querySelector("a")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  describe("with links that the page does not allow", () => {
    const VALUE =
      '<p><a href="mailto:office@example.org">Office</a> <a href="https://a.example">Site</a></p>';
    const links = (editor: HTMLElement) =>
      [...editor.querySelectorAll("a")].map((a) => a.textContent);

    it("keeps the ones that were saved while the field is edited", async () => {
      const { editor, onChange } = await renderRichtext(VALUE);
      await waitFor(() => expect(links(editor)).toEqual(["Office", "Site"]));
      expect(onChange).not.toHaveBeenCalled();
    });

    it("draws them as text when the field is only shown, and says no change", async () => {
      const { editor, onChange, rerender } = await renderRichtext(VALUE, { readOnly: true });
      await waitFor(() => expect(links(editor)).toEqual(["Site"]));
      expect(editor.textContent).toBe("Office Site");

      rerender(ui(VALUE, onChange));
      await waitFor(() => expect(links(editor)).toEqual(["Office", "Site"]));
      rerender(ui(VALUE, onChange, { readOnly: true }));
      await waitFor(() => expect(links(editor)).toEqual(["Site"]));
      expect(onChange).not.toHaveBeenCalled();
    });

    it("refuses a new one", async () => {
      await renderRichtext("<p>text</p>");
      fireEvent.click(screen.getByRole("button", { name: "Link" }));
      const address = await screen.findByLabelText("Link address");
      fireEvent.change(address, { target: { value: "mailto:office@example.org" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(address).toHaveAttribute("aria-invalid", "true");
    });
  });
});
