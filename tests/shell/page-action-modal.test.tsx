/**
 * A page action with a `modal` target opens the modal, as an action grid item
 * already did. The target carries the body, so there is nowhere to navigate.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { PageActionButton } from "@/base/shell/partials/PageActionButton";
import type { PageAction } from "@/contracts/page-contract";
import { I18nProvider } from "@/i18n/I18nProvider";

function clickModalAction() {
  const action = {
    id: "terms",
    label: "Terms",
    target: {
      kind: "modal",
      title: "Terms of use",
      blocks: [{ type: "markdown_panel", key: "body", data: { content: "Be excellent." } }],
    },
  } as unknown as PageAction;
  render(
    <I18nProvider>
      <PageActionButton action={action} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByTestId("action-terms"));
}

describe("a page action with a modal target", () => {
  afterEach(() => cleanup());

  it("opens the modal with the title the target carries", async () => {
    clickModalAction();

    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(screen.getByText("Terms of use")).toBeDefined();
  });
});
