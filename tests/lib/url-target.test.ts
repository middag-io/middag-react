import { describe, expect, it } from "vitest";

import { browserUrlTarget } from "@/base/utils/url-target";

describe("browserUrlTarget", () => {
  it.each([
    ["/\t/host", "//host"],
    ["/\n/host", "//host"],
    ["\u0000 //host \u0001", "//host"],
    ["  https://example.test/a  ", "https://example.test/a"],
    ["/changes", "/changes"],
    ["\u0000\u0000", ""],
  ])("reads %j as %j", (input, expected) => {
    expect(browserUrlTarget(input)).toBe(expected);
  });

  it("stays linear on long runs of control characters", () => {
    const input = "\u0000".repeat(200_000) + "x" + "\u0000".repeat(200_000);
    const started = performance.now();
    expect(browserUrlTarget(input)).toBe("x");
    expect(performance.now() - started).toBeLessThan(500);
  });
});
