/**
 * A page action whose target the surface cannot carry out used to do nothing
 * at all: `modal`, `panel` and `route` resolve to an empty url, and the
 * executor returned on `!target.url` with no sign that anything happened. The
 * button looked alive and was dead, which reads as a broken server.
 *
 * It now says so in dev, naming the kind, the action and the surface.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { PageActionButton } from "@/base/shell/partials/PageActionButton";
import type { PageAction } from "@/contracts/page-contract";
import { I18nProvider } from "@/i18n/I18nProvider";

function clickAction(target: PageAction["target"]) {
  const action = { id: "edit", label: "Edit", target } as PageAction;
  render(
    <I18nProvider>
      <PageActionButton action={action} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByTestId("action-edit"));
}

describe("a page action whose target the surface cannot carry out", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    cleanup();
  });

  it("warns for a panel target", () => {
    clickAction({ kind: "panel" } as PageAction["target"]);

    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0]?.[0]);
    expect(message).toContain("@middag-io/react");
    expect(message).toContain("panel");
    expect(message).toContain("edit");
  });

  it("stays quiet for a modal target, which a page action now opens", () => {
    clickAction({ kind: "modal", blocks: [] } as unknown as PageAction["target"]);

    const ours = warn.mock.calls.filter((call: unknown[]) =>
      String(call[0]).includes("[@middag-io/react] Action"),
    );
    expect(ours).toHaveLength(0);
  });

  // `route` is no longer a kind of the contract: the host resolves it and sends
  // the URL. A host still sending one is exactly the case worth a diagnostic,
  // so the shape is deliberately off-contract and the cast goes through unknown.
  it("warns for a route target the client cannot resolve", () => {
    clickAction({ kind: "route", route: "stores.edit" } as unknown as PageAction["target"]);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("route");
  });

  it("stays quiet for a target it carries out", () => {
    clickAction({ kind: "link", href: "/stores/1" } as PageAction["target"]);

    expect(warn).not.toHaveBeenCalled();
  });
});
