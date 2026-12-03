import { describe, expect, it } from "vitest";

import { evaluateCondition } from "@/base/utils/conditions";
import type { FormCondition } from "@/contracts/block-data";

type Operator = FormCondition["operator"];

/** One table row: a label, the field value (omitted key when `missing`), the condition value and the expected result. */
interface Case {
  name: string;
  field?: unknown;
  missing?: boolean;
  value?: string | string[];
  expected: boolean;
}

function run(operator: Operator, c: Case): boolean {
  const data: Record<string, unknown> = c.missing ? { other: "x" } : { target: c.field };
  return evaluateCondition({ field: "target", operator, value: c.value ?? "" }, data);
}

function table(operator: Operator, cases: Case[]): void {
  describe(operator, () => {
    it.each(cases)("$name -> $expected", (c) => {
      expect(run(operator, c)).toBe(c.expected);
    });
  });
}

describe("evaluateCondition", () => {
  it("matches boolean values against string wire values", () => {
    expect(
      evaluateCondition(
        { field: "email_notifications", operator: "equals", value: "true" },
        { email_notifications: true },
      ),
    ).toBe(true);
  });

  it("matches numeric values against string wire values", () => {
    expect(
      evaluateCondition({ field: "count", operator: "equals", value: "3" }, { count: 3 }),
    ).toBe(true);
  });

  table("equals", [
    { name: "same string", field: "a", value: "a", expected: true },
    { name: "different string", field: "a", value: "b", expected: false },
    { name: "number stringified", field: 3, value: "3", expected: true },
    { name: "boolean false stringified", field: false, value: "false", expected: true },
    { name: "null stringified", field: null, value: "null", expected: true },
    {
      name: "missing key stringified as undefined",
      missing: true,
      value: "undefined",
      expected: true,
    },
    { name: "missing key vs empty string", missing: true, value: "", expected: false },
  ]);

  table("not_equals", [
    { name: "same string", field: "a", value: "a", expected: false },
    { name: "different string", field: "a", value: "b", expected: true },
    { name: "number stringified", field: 3, value: "3", expected: false },
    { name: "missing key", missing: true, value: "a", expected: true },
  ]);

  table("in", [
    { name: "member", field: "b", value: ["a", "b"], expected: true },
    { name: "non member", field: "c", value: ["a", "b"], expected: false },
    { name: "number stringified", field: 2, value: ["1", "2"], expected: true },
    { name: "scalar condition value", field: "a", value: "a", expected: false },
    { name: "empty list", field: "a", value: [], expected: false },
  ]);

  table("not_in", [
    { name: "member", field: "b", value: ["a", "b"], expected: false },
    { name: "non member", field: "c", value: ["a", "b"], expected: true },
    { name: "number stringified", field: 2, value: ["1", "2"], expected: false },
    { name: "scalar condition value", field: "a", value: "b", expected: false },
    { name: "empty list", field: "a", value: [], expected: true },
  ]);

  table("gt", [
    { name: "number above", field: 5, value: "3", expected: true },
    { name: "number equal", field: 3, value: "3", expected: false },
    { name: "number below", field: 2, value: "3", expected: false },
    { name: "numeric string above", field: "10", value: "9", expected: true },
    { name: "numeric, not lexicographic", field: "10", value: "9.5", expected: true },
    { name: "decimal operand", field: 1.5, value: "1.25", expected: true },
    { name: "negative values", field: -1, value: "-2", expected: true },
    { name: "zero above negative", field: 0, value: "-1", expected: true },
    { name: "non-numeric field", field: "abc", value: "1", expected: false },
    { name: "empty string field", field: "", value: "-1", expected: false },
    { name: "blank string field", field: "  ", value: "-1", expected: false },
    { name: "null field", field: null, value: "-1", expected: false },
    { name: "missing key", missing: true, value: "-1", expected: false },
    { name: "true field counts as 1", field: true, value: "0", expected: true },
    { name: "false field counts as 0", field: false, value: "0", expected: false },
    { name: "true field not above 1", field: true, value: "1", expected: false },
    { name: "hex string field", field: "0x10", value: "5", expected: false },
    { name: "binary string field", field: "0b11", value: "1", expected: false },
    { name: "octal string field", field: "0o7", value: "1", expected: false },
    { name: "exponent string field", field: "1e3", value: "999", expected: true },
    { name: "leading-dot decimal field", field: ".5", value: "0.25", expected: true },
    { name: "trailing-dot decimal field", field: "5.", value: "4", expected: true },
    { name: "padded numeric string field", field: " 7 ", value: "6", expected: true },
    { name: "Infinity string field", field: "Infinity", value: "1", expected: false },
    { name: "array field", field: [5], value: "1", expected: false },
    { name: "NaN field", field: Number.NaN, value: "1", expected: false },
    { name: "Infinity field", field: Number.POSITIVE_INFINITY, value: "1", expected: false },
    { name: "non-numeric operand", field: 5, value: "abc", expected: false },
    { name: "empty operand", field: 5, value: "", expected: false },
    { name: "list operand", field: 5, value: ["1"], expected: false },
    { name: "hex operand", field: 20, value: "0x10", expected: false },
  ]);

  table("gte", [
    { name: "above", field: 5, value: "3", expected: true },
    { name: "equal", field: 3, value: "3", expected: true },
    { name: "equal across forms", field: "3.0", value: "3", expected: true },
    { name: "below", field: 2, value: "3", expected: false },
    { name: "non-numeric field", field: "x", value: "0", expected: false },
    { name: "empty string field", field: "", value: "0", expected: false },
    { name: "list operand", field: 3, value: ["3"], expected: false },
    { name: "true field equal to 1", field: true, value: "1", expected: true },
    { name: "false field equal to 0", field: false, value: "0", expected: true },
  ]);

  table("lt", [
    { name: "below", field: 2, value: "3", expected: true },
    { name: "equal", field: 3, value: "3", expected: false },
    { name: "above", field: 5, value: "3", expected: false },
    { name: "numeric string, not lexicographic", field: "9", value: "10", expected: true },
    { name: "empty string field is not zero", field: "", value: "1", expected: false },
    { name: "null field is not zero", field: null, value: "1", expected: false },
    { name: "missing key", missing: true, value: "1", expected: false },
    { name: "non-numeric operand", field: 1, value: "ten", expected: false },
  ]);

  table("lte", [
    { name: "below", field: 2, value: "3", expected: true },
    { name: "equal", field: 3, value: "3", expected: true },
    { name: "above", field: 5, value: "3", expected: false },
    { name: "non-numeric field", field: "x", value: "3", expected: false },
    { name: "object field", field: {}, value: "3", expected: false },
  ]);

  table("truthy", [
    { name: "true", field: true, expected: true },
    { name: "false", field: false, expected: false },
    { name: "null", field: null, expected: false },
    { name: "missing key", missing: true, expected: false },
    { name: "undefined", field: undefined, expected: false },
    { name: "0", field: 0, expected: false },
    { name: "0.0", field: 0.0, expected: false },
    { name: "-0", field: -0, expected: false },
    { name: "1", field: 1, expected: true },
    { name: "-1", field: -1, expected: true },
    { name: "0.5", field: 0.5, expected: true },
    { name: "string '0'", field: "0", expected: false },
    { name: "empty string", field: "", expected: false },
    { name: "string '0.0'", field: "0.0", expected: true },
    { name: "string 'false'", field: "false", expected: true },
    { name: "single space", field: " ", expected: true },
    { name: "string '00'", field: "00", expected: true },
    { name: "empty array", field: [], expected: false },
    { name: "non-empty array", field: [0], expected: true },
    { name: "empty object", field: {}, expected: true },
    { name: "condition value is ignored", field: true, value: "false", expected: true },
  ]);

  table("falsy", [
    { name: "true", field: true, expected: false },
    { name: "false", field: false, expected: true },
    { name: "null", field: null, expected: true },
    { name: "missing key", missing: true, expected: true },
    { name: "0", field: 0, expected: true },
    { name: "0.0", field: 0.0, expected: true },
    { name: "-0", field: -0, expected: true },
    { name: "string '0'", field: "0", expected: true },
    { name: "empty string", field: "", expected: true },
    { name: "string '0.0'", field: "0.0", expected: false },
    { name: "single space", field: " ", expected: false },
    { name: "empty array", field: [], expected: true },
    { name: "non-empty array", field: [""], expected: false },
    { name: "empty object", field: {}, expected: false },
    { name: "condition value is ignored", field: 0, value: "1", expected: true },
  ]);

  table("exists", [
    { name: "string", field: "a", expected: true },
    { name: "empty string", field: "", expected: true },
    { name: "0", field: 0, expected: true },
    { name: "false", field: false, expected: true },
    { name: "empty array", field: [], expected: true },
    { name: "null", field: null, expected: false },
    { name: "undefined value with key present", field: undefined, expected: false },
    { name: "missing key", missing: true, expected: false },
    { name: "condition value is ignored", field: "a", value: "b", expected: true },
  ]);

  table("empty", [
    { name: "missing key", missing: true, expected: true },
    { name: "null", field: null, expected: true },
    { name: "undefined", field: undefined, expected: true },
    { name: "empty string", field: "", expected: true },
    { name: "empty array", field: [], expected: true },
    { name: "0 is not empty", field: 0, expected: false },
    { name: "string '0' is not empty", field: "0", expected: false },
    { name: "false is not empty", field: false, expected: false },
    { name: "single space", field: " ", expected: false },
    { name: "non-empty array", field: ["a"], expected: false },
    { name: "empty object", field: {}, expected: false },
    { name: "condition value is ignored", field: "a", value: "a", expected: false },
  ]);

  table("matches", [
    { name: "anchored match", field: "abc", value: "^[a-z]+$", expected: true },
    { name: "anchored mismatch", field: "abc1", value: "^[a-z]+$", expected: false },
    { name: "unanchored substring", field: "xx42yy", value: "\\d+", expected: true },
    { name: "case-sensitive (no flags)", field: "ABC", value: "^[a-z]+$", expected: false },
    { name: "delimiters are literal", field: "abc", value: "/abc/", expected: false },
    { name: "empty pattern matches anything", field: "abc", value: "", expected: true },
    { name: "empty subject", field: "", value: "^$", expected: true },
    { name: "invalid pattern", field: "abc", value: "(", expected: false },
    { name: "invalid quantifier", field: "abc", value: "a**", expected: false },
    { name: "list pattern", field: "abc", value: ["abc"], expected: false },
    { name: "number subject", field: 123, value: "^\\d+$", expected: false },
    { name: "boolean subject", field: true, value: "true", expected: false },
    { name: "null subject", field: null, value: "null", expected: false },
    { name: "missing key", missing: true, value: ".*", expected: false },
    { name: "array subject", field: ["abc"], value: "abc", expected: false },
  ]);

  describe("empty vs falsy", () => {
    it.each([
      { name: "0", field: 0, empty: false, falsy: true },
      { name: "'0'", field: "0", empty: false, falsy: true },
      { name: "false", field: false, empty: false, falsy: true },
      { name: "''", field: "", empty: true, falsy: true },
      { name: "[]", field: [], empty: true, falsy: true },
      { name: "null", field: null, empty: true, falsy: true },
      { name: "'0.0'", field: "0.0", empty: false, falsy: false },
    ])("$name: empty=$empty falsy=$falsy", ({ field, empty, falsy }) => {
      expect(run("empty", { name: "", field, expected: empty })).toBe(empty);
      expect(run("falsy", { name: "", field, expected: falsy })).toBe(falsy);
    });
  });

  describe("exists with a missing key vs a null value", () => {
    it("is false for both, while empty is true for both", () => {
      expect(run("exists", { name: "", missing: true, expected: false })).toBe(false);
      expect(run("exists", { name: "", field: null, expected: false })).toBe(false);
      expect(run("empty", { name: "", missing: true, expected: true })).toBe(true);
      expect(run("empty", { name: "", field: null, expected: true })).toBe(true);
    });

    it("does not treat inherited properties as present", () => {
      const condition: FormCondition = { field: "toString", operator: "exists", value: "" };
      expect(evaluateCondition(condition, {})).toBe(false);
      expect(evaluateCondition({ ...condition, operator: "empty" }, {})).toBe(true);
    });
  });

  describe("unknown operator", () => {
    it.each([
      { name: "unrecognised name", operator: "contains" },
      { name: "empty string", operator: "" },
      { name: "wrong case", operator: "EQUALS" },
    ])("$name evaluates to false", ({ operator }) => {
      const condition = { field: "a", operator, value: "x" } as unknown as FormCondition;
      expect(evaluateCondition(condition, { a: "x" })).toBe(false);
    });
  });
});
