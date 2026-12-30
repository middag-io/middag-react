/**
 * A condition gives the same answer here and on the server: the cases of
 * middag-io/test-cases that the PHP library runs too.
 */
import { describe, expect, it } from "vitest";

import { evaluateCondition } from "@/base/utils/conditions";
import type { FormCondition } from "@/contracts/block-data";

import fixture from "../fixtures/condition-cases.json";

interface Step {
  field: string;
  is: string;
  value?: unknown;
  values: Record<string, unknown>;
  expect: { holds: boolean };
}

describe.each(fixture.cases)("$name", ({ steps }) => {
  it.each<Step>(steps)("$is $value over $values", ({ field, is, value, values, expect: said }) => {
    const condition = { field, operator: is, value } as unknown as FormCondition;
    expect(evaluateCondition(condition, values)).toBe(said.holds);
  });
});
