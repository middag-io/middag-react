/**
 * A condition gives the same answer here and on the server: the cases of
 * middag-io/test-cases that the PHP library runs too.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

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

/** As a browser from before Chrome 112, Firefox 116 and Safari 17. */
function takeTheVFlagAway() {
  const Native = RegExp;
  vi.stubGlobal("RegExp", function (pattern: string, flags = "") {
    if (flags.includes("v")) throw new SyntaxError("Invalid flags");
    return new Native(pattern, flags);
  });
}
afterEach(() => vi.unstubAllGlobals());

const matches = (pattern: string, value: string) =>
  evaluateCondition({ field: "f", operator: "matches", value: pattern }, { f: value });
/** What a browser with the `v` flag says, and then one with no such flag. */
const inBoth = (pattern: string, value: string) => {
  const now = matches(pattern, value);
  takeTheVFlagAway();
  return [now, matches(pattern, value)];
};

describe.each(fixture.cases)("$name", ({ steps }) => {
  it.each<Step>(steps)("$is $value over $values", ({ field, is, value, values, expect: said }) => {
    const condition = { field, operator: is, value } as unknown as FormCondition;
    expect(evaluateCondition(condition, values)).toBe(said.holds);
    takeTheVFlagAway();
    expect(evaluateCondition(condition, values)).toBe(said.holds);
  });
});

describe("a pattern in a browser without the v flag", () => {
  it.each([
    ["[\\w&&\\d]", "&"],
    ["[\\w&&\\d]", "a"],
    ["a[^x&&y]", "a&"],
    ["[!--b]", "#"],
    ["[\\]&&\\d]", "&"],
  ])("does not read the operation between sets %s", (pattern, value) => {
    takeTheVFlagAway();
    expect(matches(pattern, value)).toBe(false);
  });

  it.each([
    ["a&&b--c", "a&&b--c"],
    ["\\[&&\\]", "[&&]"],
    ["[a]--[b]", "a--b"],
    ["^[\\&\\!\\#\\%\\,\\:\\;\\<\\=\\>\\@\\`\\~]{13}$", "&!#%,:;<=>@`~"],
    ["^[\\\\\\&]{2}$", "\\&"],
  ])("reads %s as the other ones do", (pattern, value) => {
    expect(inBoth(pattern, value)).toEqual([true, true]);
  });

  // The server refuses these when the field is built. It is only about one that comes from elsewhere.
  it("says no to what only the v flag reads", () => {
    expect(inBoth("^[\\q{abc}]$", "abc")).toEqual([true, false]);
    vi.unstubAllGlobals();
    expect(inBoth("^\\p{RGI_Emoji}$", "\u{1F44D}\u{1F3FD}")).toEqual([true, false]);
    vi.unstubAllGlobals();
    // It is of the engine, and not of the flag.
    const [now, before] = inBoth("(?i:a)b", "Ab");
    expect(before).toBe(now);
  });
});
