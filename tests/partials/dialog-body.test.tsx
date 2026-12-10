/**
 * Dialogs scroll only their body: ConfirmationDialog puts the message and
 * ContentDialog puts its blocks in a DialogBody, so the title and the buttons
 * stay on screen. The message is still the dialog's accessible description.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import "../setup";

import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { registerDefaults } from "@/engine/register-defaults";
import { I18nProvider } from "@/i18n/I18nProvider";

describe("dialog body", () => {
  beforeAll(() => registerDefaults());
  afterEach(() => cleanup());

  it("ConfirmationDialog scrolls the message, not the dialog", () => {
    render(
      <I18nProvider>
        <ConfirmationDialog
          open
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          title="Accept the terms?"
          message={"Line one.\nLine two."}
        />
      </I18nProvider>,
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.className).toContain("max-h-[85vh]");
    const body = dialog.querySelector('[data-slot="dialog-body"]');
    expect(body?.textContent).toContain("Line one.");
    // Still the accessible description.
    const describedBy = dialog.getAttribute("aria-describedby");
    expect(describedBy && document.getElementById(describedBy)?.textContent).toContain("Line two.");
  });

  it("ContentDialog puts its blocks in the scrolling body", () => {
    render(
      <I18nProvider>
        <ContentDialog
          open
          onClose={vi.fn()}
          title="Import guide"
          blocks={[{ key: "g", type: "markdown_panel", data: { content: "Step one" } }]}
        />
      </I18nProvider>,
    );
    const body = screen.getByRole("dialog").querySelector('[data-slot="dialog-body"]');
    expect(body).not.toBeNull();
    expect(body?.className).toContain("space-y-6");
  });
});
