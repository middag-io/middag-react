/**
 * ImmersiveShell accessibility — the page title is the level-1 heading and a
 * skip link (on by default, opt out with skipLink={false}) targets the main
 * region, which carries the id the link points to.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { ImmersiveShell } from "@/base/shell/ImmersiveShell";
import { I18nProvider } from "@/i18n/I18nProvider";

import { mockUsePage } from "../setup";

function renderShell(skipLink?: boolean) {
  mockUsePage.mockReturnValue({
    props: {
      theme: { strings: {} },
      flash: {},
      locale: "en",
      scope: {},
      contract: {
        page: { key: "wizard", title: "Setup wizard", breadcrumbs: [], actions: [] },
      },
    },
    url: "/wizard",
  });

  return render(
    <I18nProvider>
      <ImmersiveShell skipLink={skipLink}>
        <div>content</div>
      </ImmersiveShell>
    </I18nProvider>,
  );
}

describe("ImmersiveShell accessibility", () => {
  afterEach(cleanup);

  it("renders the page title as the level-1 heading", () => {
    renderShell();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Setup wizard");
    expect(heading.getAttribute("data-slot")).toBe("page-title");
  });

  it("renders a skip link first that targets the main region", () => {
    const { container } = renderShell();
    const link = container.querySelector('[data-slot="skip-link"]');
    expect(link).not.toBeNull();
    expect(link?.getAttribute("href")).toBe("#middag-main-content");
    // First focusable element of the shell.
    expect(container.querySelector("a, button")).toBe(link);

    const main = screen.getByRole("main");
    expect(main.id).toBe("middag-main-content");
    // Focusable by the skip link without entering the tab order.
    expect(main.getAttribute("tabindex")).toBe("-1");
  });

  it("omits the skip link when skipLink is false", () => {
    const { container } = renderShell(false);
    expect(container.querySelector('[data-slot="skip-link"]')).toBeNull();
    expect(screen.getByRole("main").id).toBe("middag-main-content");
  });
});
