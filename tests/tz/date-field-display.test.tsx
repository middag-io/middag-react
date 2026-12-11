import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

// Runs in UTC, America/Sao_Paulo and America/New_York (vitest projects).

import { DateField } from "@/base/form/fields/DateField";
import { I18nProvider } from "@/i18n/I18nProvider";

import { mockUsePage } from "../setup";

const basePage = mockUsePage();

afterEach(() => {
  cleanup();
  mockUsePage.mockReturnValue(basePage);
});

/** The host sends the locale in the shared props; the provider follows it. */
function withLocale(locale: string) {
  mockUsePage.mockReturnValue({ ...basePage, props: { ...basePage.props, locale } });
}

function renderDate(value: string, mode: "date" | "datetime" = "date") {
  const onChange = vi.fn();
  render(
    <I18nProvider>
      <DateField id="when" value={value} onChange={onChange} mode={mode} />
    </I18nProvider>,
  );
  return { onChange, trigger: document.getElementById("when") as HTMLElement };
}

describe("DateField display", () => {
  it("shows the picked date in the person's locale, not a fixed English format", async () => {
    withLocale("pt_BR");
    const { trigger } = renderDate("2026-12-11");
    await waitFor(() => expect(trigger.textContent).toContain("11/12/2026"));
    expect(screen.queryByText(/Dec/)).toBeNull();
  });

  it("uses the English order for English", async () => {
    withLocale("en");
    const { trigger } = renderDate("2026-12-11");
    await waitFor(() => expect(trigger.textContent).toContain("12/11/2026"));
  });

  it("keeps the time next to the date in datetime mode", async () => {
    withLocale("pt_BR");
    const { trigger } = renderDate("2026-12-11T09:30", "datetime");
    await waitFor(() => expect(trigger.textContent).toContain("11/12/2026 09:30"));
  });
});
