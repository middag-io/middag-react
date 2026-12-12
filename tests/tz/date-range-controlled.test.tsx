import { useRef, useState, type ReactElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { DateRangeField } from "@/base/form/fields/DateRangeField";
import type { FormPanelBlockData } from "@/contracts/block-data";
import { I18nProvider } from "@/i18n/I18nProvider";

import { block } from "../helpers";
import { mockRouter } from "../setup";

// Runs in UTC, America/Sao_Paulo and America/New_York (vitest projects).
// The parent stores what the field emits and passes it back as `value`, as
// FormPanelBlock does through form.setValue/useWatch. The field must settle
// instead of re-emitting a new value on every render. A passive-effect loop
// does not throw (React only logs "Maximum update depth exceeded"), so the
// wrapper stops feeding values back after FEEDBACK_CAP calls: a loop then
// fails the call-count assertion instead of hanging the run.

const FEEDBACK_CAP = 25;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Controlled({
  initial,
  onChange,
}: {
  initial: unknown;
  onChange: (value: unknown) => void;
}): ReactElement {
  const [value, setValue] = useState<unknown>(initial);
  const fed = useRef(0);
  // Inline, a new handler on every render, as FormPanelBlock and
  // InlineEditablePanel pass it: the field must not depend on its identity.
  return (
    <I18nProvider>
      <DateRangeField
        id="range"
        value={value}
        onChange={(next) => {
          onChange(next);
          if (fed.current >= FEEDBACK_CAP) return;
          fed.current += 1;
          setValue(next);
        }}
      />
    </I18nProvider>
  );
}

function renderControlled(initial: unknown) {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  const onChange = vi.fn();
  let thrown: unknown;
  try {
    render(<Controlled initial={initial} onChange={onChange} />);
  } catch (error) {
    thrown = error;
  }
  return { errors, onChange, thrown: () => thrown };
}

function expectNoUpdateLoop(errors: { mock: { calls: unknown[][] } }, thrown: unknown): void {
  expect(String(thrown ?? "")).not.toMatch(/Maximum update depth/);
  const messages = errors.mock.calls.map((call: unknown[]) => call.map(String).join(" "));
  expect(messages.filter((m: string) => /Maximum update depth/.test(m))).toEqual([]);
}

describe("date_range with a controlled value", () => {
  it("settles when the parent feeds the emitted value back while typing", () => {
    const { errors, onChange, thrown } = renderControlled(undefined);
    expectNoUpdateLoop(errors, thrown());
    expect(onChange.mock.calls.length).toBeLessThanOrEqual(3);
    onChange.mockClear();

    try {
      act(() => {
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "2026-12-11" } });
      });
    } catch (error) {
      expectNoUpdateLoop(errors, error);
    }
    expectNoUpdateLoop(errors, undefined);
    expect(onChange.mock.calls.length).toBeGreaterThan(0);
    expect(onChange.mock.calls.length).toBeLessThanOrEqual(3);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: "day", startDate: "2026-12-11" }),
    );
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toMatch(
      /2026-12-11|12\/11\/2026/,
    );
  });

  it("settles when mounting with a saved YYYY-MM-DD range", () => {
    const saved = {
      period: "day",
      operator: "between",
      startDate: "2026-12-11",
      endDate: "2026-12-15",
    };
    const { errors, onChange, thrown } = renderControlled(saved);
    expectNoUpdateLoop(errors, thrown());
    expect(onChange.mock.calls.length).toBeLessThanOrEqual(3);
    for (const [sent] of onChange.mock.calls as [Record<string, unknown>][]) {
      expect(sent).toMatchObject({ startDate: "2026-12-11", endDate: "2026-12-15" });
    }

    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.value).toMatch(/12\/11\/2026/);
    expect(input.value).toMatch(/12\/15\/2026/);
  });

  it("reads a legacy ISO instant as the calendar day of the browser zone", () => {
    // Midnight of 2026-12-11 in Sao Paulo, saved before the wire carried
    // calendar dates. In New York that instant is still 2026-12-10.
    const expected = process.env.TZ === "America/New_York" ? "2026-12-10" : "2026-12-11";
    const { errors, onChange, thrown } = renderControlled({
      period: "day",
      operator: "is",
      startDate: "2026-12-11T03:00:00.000Z",
    });
    expectNoUpdateLoop(errors, thrown());
    expect(onChange.mock.calls.length).toBeGreaterThan(0);
    expect(onChange.mock.calls.length).toBeLessThanOrEqual(3);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: "day", startDate: expected }),
    );
    const [y, m, d] = expected.split("-");
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toContain(`${m}/${d}/${y}`);
  });
});

describe("date_range in a FormPanelBlock", () => {
  afterEach(() => vi.clearAllMocks());

  it("submits the date the user typed", async () => {
    const data: FormPanelBlockData = {
      action: "/api/reports",
      method: "post",
      schema: [
        {
          kind: "field",
          key: "period",
          component: "date_range",
          props: { label: "Period" },
        },
      ],
      values: {},
      errors: {},
      meta: { submitLabel: "Save", validation: "both" },
    };
    render(
      <I18nProvider>
        <FormPanelBlock block={block("form_panel", "date-range-typed", data)} />
      </I18nProvider>,
    );

    const input = (await screen.findByRole("textbox")) as HTMLInputElement;
    act(() => {
      fireEvent.change(input, { target: { value: "2026-12-20" } });
    });

    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() => expect(mockRouter.post).toHaveBeenCalledTimes(1));
    expect(mockRouter.post).toHaveBeenCalledWith(
      "/api/reports",
      expect.objectContaining({
        period: expect.objectContaining({ period: "day", startDate: "2026-12-20" }),
      }),
      expect.any(Object),
    );
    expect(input.value).toMatch(/2026-12-20|12\/20\/2026/);
  });
});
