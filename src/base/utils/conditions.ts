/**
 * Shared condition evaluation for FormPanelBlock and DenseTableBlock.
 *
 * Mirrors the server-side form condition evaluator so a condition gives the
 * same result in the browser and on submit. On the wire the condition value
 * is a string or a list of strings.
 *
 * - `equals`/`not_equals`/`in`/`not_in`: the field value is stringified and
 *   compared with the wire string(s).
 * - `gt`/`gte`/`lt`/`lte`: both sides are compared as numbers; a side that is
 *   not a finite number (blank or non-decimal string, null, array, object...)
 *   makes the condition false. A boolean field value counts as 1 or 0.
 * - `truthy`/`falsy`: PHP's boolean cast. Falsy is null, undefined, false, 0,
 *   -0, '0', '' and []; every other value is truthy (including '0.0', ' ',
 *   {} and non-empty arrays). The condition value is ignored.
 * - `exists`: the key is present and its value is not null/undefined.
 * - `empty`: the key is missing, or its value is null/undefined, '' or [].
 *   Unlike `falsy`, 0, '0' and false are not empty.
 * - `matches`: the condition value is an ECMAScript pattern without
 *   delimiters, read with the `v` flag, as the `pattern` of a field. It looks
 *   anywhere in the value. A pattern that the browser does not read, a
 *   non-string pattern or a non-string field value gives false.
 * - Any unknown operator gives false.
 */

import { readPatternInAnyBrowser } from "@/base/utils/pattern";
import type { FormCondition } from "@/contracts/block-data";

/** PHP's `(bool)` cast for the values a JSON payload or form state can hold. */
function isPhpTruthy(value: unknown): boolean {
  if (value === null || value === undefined || value === false) return false;
  // PHP casts NAN to true; only 0 and -0 are false.
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value !== "" && value !== "0";
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * Decimal numeric strings only, as PHP 8 reads them: optional surrounding
 * whitespace, sign, digits with an optional fraction and exponent. Hex,
 * binary and octal literals are not numeric for PHP, so they are rejected
 * here even though `Number()` would parse them.
 */
const NUMERIC_STRING = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * A finite number for a number, a boolean (1 or 0) or a decimal numeric
 * string; null for anything else.
 */
function toFiniteNumber(value: unknown): number | null {
  let parsed: number;
  if (typeof value === "number") {
    parsed = value;
  } else if (typeof value === "boolean") {
    parsed = value ? 1 : 0;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!NUMERIC_STRING.test(trimmed)) return null;
    parsed = Number(trimmed);
  } else {
    return null;
  }
  return Number.isFinite(parsed) ? parsed : null;
}

function compareNumbers(
  fieldValue: unknown,
  condValue: unknown,
  compare: (left: number, right: number) => boolean,
): boolean {
  const left = toFiniteNumber(fieldValue);
  const right = toFiniteNumber(condValue);
  if (left === null || right === null) return false;
  return compare(left, right);
}

function matchesPattern(fieldValue: unknown, pattern: unknown): boolean {
  if (typeof fieldValue !== "string" || typeof pattern !== "string") return false;
  return readPatternInAnyBrowser(pattern)?.test(fieldValue) ?? false;
}

export function evaluateCondition(
  condition: FormCondition,
  data: Record<string, unknown>,
): boolean {
  const hasKey = Object.prototype.hasOwnProperty.call(data, condition.field);
  const fieldValue: unknown = hasKey ? data[condition.field] : undefined;
  const condValue: unknown = condition.value;
  // Widened so a value outside the declared union reaches the default branch.
  const operator: string = condition.operator;

  switch (operator) {
    case "equals":
      return String(fieldValue) === String(condValue);
    case "not_equals":
      return String(fieldValue) !== String(condValue);
    case "in":
      return Array.isArray(condValue) && condValue.includes(String(fieldValue));
    case "not_in":
      return Array.isArray(condValue) && !condValue.includes(String(fieldValue));
    case "gt":
      return compareNumbers(fieldValue, condValue, (a, b) => a > b);
    case "gte":
      return compareNumbers(fieldValue, condValue, (a, b) => a >= b);
    case "lt":
      return compareNumbers(fieldValue, condValue, (a, b) => a < b);
    case "lte":
      return compareNumbers(fieldValue, condValue, (a, b) => a <= b);
    case "truthy":
      return isPhpTruthy(fieldValue);
    case "falsy":
      return !isPhpTruthy(fieldValue);
    case "exists":
      return hasKey && fieldValue !== null && fieldValue !== undefined;
    case "empty":
      return (
        !hasKey ||
        fieldValue === null ||
        fieldValue === undefined ||
        fieldValue === "" ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );
    case "matches":
      return matchesPattern(fieldValue, condValue);
    default:
      return false;
  }
}
