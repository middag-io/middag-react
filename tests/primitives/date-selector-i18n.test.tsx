/**
 * DateSelector i18n — the month navigation names are optional in
 * DateSelectorI18nConfig, so a full config written without them still
 * type-checks and the buttons fall back to the default English names.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import {
  DateSelector,
  DEFAULT_DATE_SELECTOR_I18N,
  type DateSelectorI18nConfig,
} from "@/primitives/reui/date-selector";

describe("DateSelector i18n", () => {
  afterEach(cleanup);

  it("accepts a full config without the month navigation names", () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { previousMonth, nextMonth, ...rest } = DEFAULT_DATE_SELECTOR_I18N;
    const config: DateSelectorI18nConfig = rest;

    render(<DateSelector i18n={config} />);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDefined();
  });

  it("falls back to the defaults when the names are explicitly undefined", () => {
    render(<DateSelector i18n={{ previousMonth: undefined, nextMonth: undefined }} />);
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDefined();
  });

  it("uses translated names when given", () => {
    render(<DateSelector i18n={{ previousMonth: "Mês anterior", nextMonth: "Próximo mês" }} />);
    expect(screen.getByRole("button", { name: "Mês anterior" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Próximo mês" })).toBeDefined();
  });
});
