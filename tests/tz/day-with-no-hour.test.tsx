/**
 * A day with no hour is the same day in every zone. This file runs in UTC and
 * again in America/Sao_Paulo and America/New_York (vitest projects), where a
 * day read as UTC is shown as the day before.
 */

import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { formatColumnValue } from "@/base/utils/column-format";
import { i18n, i18nReady } from "@/i18n/instance";
import { useTranslation } from "@/i18n/useTranslation";

const DAY = "2024-06-14";

describe("a day with no hour", () => {
  it("is that day in the column of a table", () => {
    expect(formatColumnValue(DAY, "date", null, "en")).toBe("Jun 14, 2024");
    expect(formatColumnValue(DAY, "date", { dateStyle: "short" }, "pt-BR")).toBe("14/06/2024");
    expect(formatColumnValue(DAY, "datetime", null, "en")).toContain("Jun 14, 2024");
  });

  it("is that day in formatDate and formatDateTime", async () => {
    await i18nReady;
    await i18n.changeLanguage("en");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
    );
    const { result } = renderHook(() => useTranslation(), { wrapper });
    expect(result.current.formatDate(DAY)).toBe("Jun 14, 2024");
    expect(result.current.formatDateTime(DAY)).toContain("Jun 14, 2024");
    // A day that does not exist does not take the page down.
    expect(() => result.current.formatDate("2024-02-31")).not.toThrow();
  });

  it("falls back to plain text when the day does not exist", () => {
    expect(formatColumnValue("2024-02-31", "date", null, "en")).toBeNull();
  });

  it("does not touch a moment, which is shown in the zone of the reader", () => {
    const moment = "2024-06-14T01:00:00Z";
    const shown = new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(moment));
    expect(formatColumnValue(moment, "date", null, "en")).toBe(shown);
    if (process.env.TZ !== "UTC") expect(shown).toBe("Jun 13, 2024");
  });
});
