/**
 * ConfirmationDialog intent: absent is a neutral dialog, a known ActionIntent
 * styles the confirm button like that action, and an unknown intent is styled
 * as danger (fail safe).
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { ActionBar } from "@/base/partials/ActionBar";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { I18nProvider } from "@/i18n/I18nProvider";
import { TEST_IDS } from "@/lib/test-ids";

function confirmButton(intent?: string): HTMLElement {
  render(
    <I18nProvider>
      <ConfirmationDialog
        open
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Proceed?"
        message="Are you sure?"
        intent={intent}
      />
    </I18nProvider>,
  );
  return screen.getByTestId(TEST_IDS.confirmDialogConfirm);
}

describe("ConfirmationDialog intent", () => {
  afterEach(() => cleanup());

  it("renders the default confirm button when no intent is given", () => {
    const button = confirmButton();
    expect(button.className).toContain("bg-primary");
    expect(button.className).not.toContain("bg-destructive");
  });

  it("styles the confirm button as destructive for the danger intent", () => {
    expect(confirmButton("danger").className).toContain("bg-destructive");
  });

  it("styles the confirm button like a known non-danger intent", () => {
    const ghost = confirmButton("ghost");
    expect(ghost.className).not.toContain("bg-destructive");
    expect(ghost.className).not.toContain("bg-primary");
    cleanup();
    const primary = confirmButton("primary");
    expect(primary.className).toContain("bg-primary");
    cleanup();
    const warning = confirmButton("warning");
    expect(warning.className).not.toContain("bg-destructive");
  });

  it("treats an unknown intent as danger", () => {
    expect(confirmButton("obliterate").className).toContain("bg-destructive");
  });
});

describe("ActionBar confirmation intent", () => {
  afterEach(() => cleanup());

  function openBulkConfirm(confirmationIntent?: string): HTMLElement {
    render(
      <I18nProvider>
        <ActionBar
          selectedCount={2}
          totalCount={2}
          onAction={vi.fn()}
          actions={[
            {
              id: "purge",
              label: "Purge",
              intent: "danger",
              target: { kind: "request", endpoint: "/x/purge", method: "post" },
              confirmation: {
                title: "Purge rows",
                message: "Purge the selected rows?",
                intent: confirmationIntent,
              },
            },
          ]}
        />
      </I18nProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Purge" }));
    return screen.getByTestId(TEST_IDS.confirmDialogConfirm);
  }

  it("opens a neutral dialog when the confirmation has no intent, even for a danger action", () => {
    const button = openBulkConfirm();
    expect(button.className).toContain("bg-primary");
    expect(button.className).not.toContain("bg-destructive");
  });

  it("styles the confirm button from the confirmation intent", () => {
    expect(openBulkConfirm("danger").className).toContain("bg-destructive");
  });
});
