/**
 * Design-token gate (scripts/check-design-tokens.mjs).
 *
 * src/base must stay on the tokens of the design decisions: no fixed color,
 * no space off the scale, no bare font size or semibold, no fixed radius, no
 * bare z-index or duration. The scanner itself is pinned on samples, and the
 * real tree must have no finding.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { scanSource } from "../../scripts/check-design-tokens.mjs";

const rules = (src: string) => scanSource(src).map((f) => `${f.rule}:${f.match}`);

describe("check-design-tokens scanner", () => {
  it("flags fixed colors and palette utilities", () => {
    expect(
      rules(`<div className="bg-zinc-100 text-white" style={{ color: "#ff0000" }} />`),
    ).toEqual(["color:bg-zinc-100", "color:text-white", "color:#ff0000"]);
    expect(rules(`const c = "oklch(1 0 0 / 0.1)";`)).toEqual(["color:oklch("]);
  });

  it("flags space off the scale but keeps the scale and token references", () => {
    expect(
      rules(`"px-2.5 gap-7 p-[13px] mt-4 gap-1.5 px-[var(--content-padding)] -mx-[var(--x)]"`),
    ).toEqual(["space:px-2.5", "space:gap-7", "space:p-[13px]"]);
  });

  it("flags bare type, radius, layer and duration, not their tokens", () => {
    expect(
      rules(
        `"text-sm font-semibold rounded-md z-50 duration-150 type-body rounded-small z-modal duration-fast font-medium"`,
      ),
    ).toEqual([
      "type:text-sm",
      "type:font-semibold",
      "radius:rounded-md",
      "layer:z-50",
      "motion:duration-150",
    ]);
  });

  it("does not read semantic tokens as palette colors", () => {
    expect(
      rules(`"bg-primary text-destructive-text border-input ring-ring bg-(--highlight-1-subtle)"`),
    ).toEqual([]);
  });

  it("honors a reasoned opt-out on the line or the line above", () => {
    expect(rules(`"bg-black/40" // design-tokens-ignore: backdrop`)).toEqual([]);
    expect(rules(`// design-tokens-ignore: backdrop\n"bg-black/40"`)).toEqual([]);
    expect(rules(`"bg-black/40" // design-tokens-ignore:`)).toEqual(["color:bg-black/40"]);
  });
});

describe("src/base", () => {
  it("has no design-token finding", () => {
    const root = path.resolve(__dirname, "../..");
    const out = execFileSync(process.execPath, ["scripts/check-design-tokens.mjs", "--json"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(JSON.parse(out)).toEqual([]);
  });
});
