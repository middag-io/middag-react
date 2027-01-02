// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ALL_ENGINES, enginesFor } from "../browser/engines";

const names = ALL_ENGINES.map(([name]) => name);
const workflow = readFileSync(path.resolve(__dirname, "../../.github/workflows/ci.yml"), "utf8");

describe("the browsers of CI", () => {
  it("has a job for each browser of the suites", () => {
    const list = /^ +engine: \[(.+)\]$/m.exec(workflow)?.[1];
    expect(list?.split(",").map((name) => name.trim())).toEqual(names);
  });

  it("keeps one browser by its name, and all of them without one", () => {
    for (const name of names) expect(enginesFor(name).map(([engine]) => engine)).toEqual([name]);
    expect(enginesFor(undefined)).toBe(ALL_ENGINES);
    expect(enginesFor("")).toBe(ALL_ENGINES);
  });

  it("refuses a name it does not know, so that a job never passes with no browser", () => {
    expect(() => enginesFor("safari")).toThrow(/chromium, firefox, webkit/);
  });
});
