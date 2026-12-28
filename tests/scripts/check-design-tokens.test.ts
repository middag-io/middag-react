/**
 * Design-token gate (scripts/check-design-tokens.mjs).
 *
 * src/base must stay on the tokens of the design decisions: no fixed color,
 * no space off the scale, no bare font size or semibold, no fixed radius, no
 * bare z-index or duration. The scanner itself is pinned on samples, and the
 * real tree must have no finding.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { scanCss, scanEntryCss, scanSource } from "../../scripts/check-design-tokens.mjs";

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

  it("flags a bare duration inside animate-[…], not a token or a plain animation", () => {
    expect(
      rules(
        `"animate-[slideIn_250ms_ease-out] animate-[fade_0.2s] animate-[slideIn_var(--duration-slow)_ease-out] animate-spin z-command"`,
      ),
    ).toEqual(["motion:animate-[slideIn_250ms_ease-out]", "motion:animate-[fade_0.2s]"]);
  });

  it("flags an icon sized by a number, on one line or several, not the icon scale", () => {
    const findings = scanSource(
      [
        `<HugeiconsIcon icon={A} size={14} />`,
        `<HugeiconsIcon`,
        `  icon={B}`,
        `  size={18}`,
        `/>`,
        `<HugeiconsIcon icon={C} className="icon-sm" />`,
        `<HugeiconsIcon icon={D} size={config.iconSize} />`,
      ].join("\n"),
    );

    expect(findings.map((f) => `${f.rule}:${f.line}:${f.match}`)).toEqual([
      "icon:1:size={14}",
      "icon:2:size={18}",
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

describe("check-design-tokens CSS scanner", () => {
  const css = (src: string) => scanCss(src).map((f) => `${f.rule}:${f.match}`);

  it("flags literal colors, spacing, radius, type, layer and time in declarations", () => {
    expect(
      css(
        `.a { color: #ff0000; padding: 12px; border-radius: 4px; font-size: 13px; font-weight: 600; z-index: 50; transition: opacity 150ms; box-shadow: 0 2px 4px var(--shadow-color); }`,
      ),
    ).toEqual([
      "color:#ff0000",
      "space:padding: 12px",
      "radius:border-radius: 4px",
      "type:font-size: 13px",
      "type:font-weight: 600",
      "layer:z-index: 50",
      "motion:transition: 150ms",
      "shadow:box-shadow: 2px",
      "shadow:box-shadow: 4px",
    ]);
  });

  it("keeps tokens, var() fallbacks, zero and custom property definitions", () => {
    expect(
      css(
        `.a { padding: var(--space-2, 8px); margin: 0; animation-delay: 0ms; color: var(--primary); --local: #0000; transition-duration: var(--duration-fast, 100ms); box-shadow: var(--elevation-overlay); border: 1px solid var(--border); width: 320px; }`,
      ),
    ).toEqual([]);
  });

  it("ignores comments and honors a reasoned opt-out", () => {
    expect(
      css(`/* padding: 12px */\n.a { z-index: 1; /* design-tokens-ignore: local stacking */ }`),
    ).toEqual([]);
    expect(css(`.a {\n  /* design-tokens-ignore: local stacking */\n  z-index: 1;\n}`)).toEqual([]);
  });
});

describe("src/tailwind.css", () => {
  it("is checked for fixed colors, and for nothing else", () => {
    expect(
      scanEntryCss(`.a { padding: 13px; border-color: oklch(0.3 0 0); }`).map((f) => f.rule),
    ).toEqual(["color"]);
  });

  it("is part of what the script reads", () => {
    const script = readFileSync(
      path.resolve(__dirname, "../../scripts/check-design-tokens.mjs"),
      "utf8",
    );
    expect(script).toContain("...scanEntryCss(readFileSync(ENTRY_CSS");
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
