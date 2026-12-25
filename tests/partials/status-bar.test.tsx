import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { StatusBar } from "@/base/partials/StatusBar";
import { StatusIndicator } from "@/base/partials/StatusIndicator";
import { I18nProvider } from "@/i18n/I18nProvider";

describe("StatusBar", () => {
  afterEach(() => cleanup());

  it("localizes the tone enum in item aria-labels", () => {
    render(
      <I18nProvider>
        <StatusBar items={[{ key: "errors", label: "Errors", value: "3", tone: "danger" }]} />
      </I18nProvider>,
    );

    // The raw enum "danger" must not leak to AT — it is mapped to "critical".
    expect(screen.getByLabelText("Errors: 3, critical")).toBeDefined();
    expect(screen.queryByLabelText("Errors: 3, status danger")).toBeNull();
  });

  it("uses a localized container label instead of hardcoded PT", () => {
    render(
      <I18nProvider>
        <StatusBar items={[{ key: "ok", label: "Uptime", value: "99.9%", tone: "success" }]} />
      </I18nProvider>,
    );

    expect(screen.getByRole("status", { name: "System status" })).toBeDefined();
  });
});

describe("StatusIndicator", () => {
  afterEach(() => cleanup());

  it("shows the label as visible text, with no aria-label on a generic span", () => {
    render(
      <I18nProvider>
        <StatusIndicator status="active" label="Active" />
      </I18nProvider>,
    );

    expect(screen.getByText("Active")).toBeDefined();
    expect(document.querySelector("[aria-label]")).toBeNull();
  });

  it("names the status for screen readers (visually hidden) when no label is given", () => {
    render(
      <I18nProvider>
        <StatusIndicator status="connected" />
      </I18nProvider>,
    );

    expect(screen.getByText("Status: connected").className).toContain("sr-only");
  });
});
