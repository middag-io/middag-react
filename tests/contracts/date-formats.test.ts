/**
 * `date` and `datetime` are two fields in the contract, each with its own
 * format for `min` and `max`.
 */

import { describe, expect, it } from "vitest";

import { FormFieldNodeSchema } from "@/contracts/generated/schemas";

const DAY = "2027-01-31";
const MOMENT = "2027-01-31T08:30";

const field = (component: "date" | "datetime", bound: string) => ({
  kind: "field",
  key: "when",
  component,
  props: { label: "When", min: bound, max: bound },
});

describe("the limits of a date field", () => {
  it.each([
    ["date", DAY],
    ["datetime", MOMENT],
  ] as const)("a %s accepts its own format", (component, bound) => {
    expect(FormFieldNodeSchema.safeParse(field(component, bound)).success).toBe(true);
  });

  it.each([
    ["date", MOMENT],
    ["datetime", DAY],
  ] as const)("a %s refuses the format of the other", (component, bound) => {
    expect(FormFieldNodeSchema.safeParse(field(component, bound)).success).toBe(false);
  });

  it.each([
    ["date", "2027-02-30"],
    ["datetime", "2027-02-30T08:30"],
  ] as const)("a %s refuses a day that is not in the calendar", (component, bound) => {
    expect(FormFieldNodeSchema.safeParse(field(component, bound)).success).toBe(false);
  });
});
