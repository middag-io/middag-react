/**
 * Theme contrast gate (scripts/check-contrast.mjs).
 *
 * Every text pair the components render must reach WCAG AA (4.5:1) and the
 * focus ring and the input border 3:1, in light and dark mode, for the default tokens and for
 * every bundled theme layered on top of them. Known failures are named in KNOWN_EXCEPTIONS.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  applyExceptions,
  contrastRatio,
  DEFAULT_TOKENS,
  defaultTargets,
  KNOWN_EXCEPTIONS,
  measure,
  parseThemes,
  resolve,
  TEXT_PAIRS,
  tokenBlocks,
  UI_PAIRS,
} from "../../scripts/check-contrast.mjs";
import type { KnownException } from "../../scripts/check-contrast.mjs";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("check-contrast", () => {
  it("measures black on white as 21:1 and white on white as 1:1", () => {
    // Arrange
    const tokens = {
      black: [0, 0, 0] as [number, number, number],
      white: [1, 0, 0] as [number, number, number],
    };

    // Act
    const max = contrastRatio(resolve(tokens, "black"), resolve(tokens, "white"));
    const min = contrastRatio(resolve(tokens, "white"), resolve(tokens, "white"));

    // Assert
    expect(max).toBeCloseTo(21, 1);
    expect(min).toBe(1);
  });

  it("flags a pair below the minimum", () => {
    const css = ":root { --fg: oklch(0.8 0 0); --bg: oklch(1 0 0); }";

    const rows = measure(css, { textPairs: [["fg", "bg"]], uiPairs: [] });

    expect(rows).toHaveLength(2);
    expect(rows.every((r) => !r.pass)).toBe(true);
  });

  it("keeps a theme's light value in dark mode unless its dark block redeclares it", () => {
    const base = parseThemes(":root { --a: oklch(0.5 0 0); } :root.dark { --a: oklch(0.2 0 0); }");

    const themes = parseThemes(".theme-x { --a: oklch(0.9 0 0); }", base);

    expect(themes.light.a).toEqual([0.9, 0, 0]);
    expect(themes.dark.a).toEqual([0.9, 0, 0]);
  });

  it("every text pair of the default tokens reaches AA in light and dark mode", () => {
    const failures = measure(read(DEFAULT_TOKENS)).filter((r) => !r.pass);

    expect(failures).toEqual([]);
  });

  it("every text pair of the classic theme reaches AA on top of the default tokens", () => {
    const base = parseThemes(read(DEFAULT_TOKENS));

    const failures = measure(read("src/base/theme/themes/classic.css"), { base }).filter(
      (r) => !r.pass,
    );

    expect(failures).toEqual([]);
  });

  it("measures the input border against the canvas and cards", () => {
    expect(UI_PAIRS).toEqual(
      expect.arrayContaining([
        ["input", "background"],
        ["input", "card"],
      ]),
    );
  });

  it("measures muted text on the active sidebar item", () => {
    expect(TEXT_PAIRS).toEqual(expect.arrayContaining([["muted-foreground", "sidebar-accent"]]));
  });

  it("the input border reaches 3:1 on background and card in light and dark mode", () => {
    const rows = measure(read(DEFAULT_TOKENS)).filter((r) => r.kind === "ui" && r.fg === "input");

    expect(rows.map((r) => `${r.mode} ${r.bg}`).sort()).toEqual([
      "dark background",
      "dark card",
      "light background",
      "light card",
    ]);
    expect(rows.filter((r) => !r.pass)).toEqual([]);
  });
  it('reads the dark block from its real selector (.dark, [data-theme="dark"])', () => {
    const css = `:root { --fg: oklch(0.2 0 0); --bg: oklch(1 0 0); }
.dark,
[data-theme="dark"] { --fg: oklch(0.95 0 0); --bg: oklch(0.15 0 0); }`;

    const themes = parseThemes(css);

    expect(themes.hasDark).toBe(true);
    expect(themes.dark.fg).toEqual([0.95, 0, 0]);
    expect(themes.dark.bg).toEqual([0.15, 0, 0]);
  });

  it("merges repeated theme blocks, resolves hex and var(), and skips element rules", () => {
    const css = `.theme-x { --brand: #ffffff; --fg: var(--brand); }
.theme-x { font-family: sans-serif; --bg: oklch(0.2 0 0); }
.dark .theme-x,
[data-theme="dark"] .theme-x { --fg: oklch(0.1 0 0); }
.dark .theme-x .button,
[data-theme="dark"] .theme-x .button { --fg: oklch(0.9 0 0); }`;

    const blocks = tokenBlocks(css);
    const themes = parseThemes(css);

    expect(blocks.lightCount).toBe(2);
    expect(blocks.darkCount).toBe(1);
    expect(themes.light.fg[0]).toBeCloseTo(1, 3);
    expect(themes.light.bg).toEqual([0.2, 0, 0]);
    expect(themes.dark.fg).toEqual([0.1, 0, 0]);
  });

  it("reports a file with no dark block, so the dark mode cannot pass unmeasured", () => {
    expect(parseThemes(":root { --fg: oklch(0.2 0 0); }").hasDark).toBe(false);
  });

  it("measures the default tokens and every bundled theme", () => {
    const targets = defaultTargets(root);

    expect(targets[0]).toBe(DEFAULT_TOKENS);
    expect(targets).toEqual(
      expect.arrayContaining([
        "src/base/theme/themes/classic.css",
        "src/base/theme/themes/middag.css",
      ]),
    );
  });

  function engineReport(overrides: Record<string, string> = {}) {
    const defaults = parseThemes(overrides[DEFAULT_TOKENS] ?? read(DEFAULT_TOKENS));
    const report: Record<string, ReturnType<typeof measure>> = {};
    for (const file of defaultTargets(root)) {
      const css = overrides[file] ?? read(file);
      report[file] = measure(css, { base: file === DEFAULT_TOKENS ? null : defaults });
    }
    return report;
  }

  it("every bundled theme passes except the named exceptions, and no exception is stale", () => {
    const { failing, known, stale } = applyExceptions(engineReport());

    expect(failing).toEqual([]);
    expect(stale).toEqual([]);
    expect(known).toHaveLength(KNOWN_EXCEPTIONS.length);
    expect(KNOWN_EXCEPTIONS.every((e) => e.reason.length > 0)).toBe(true);
  });

  it("catches a dark-mode regression in the default tokens", () => {
    const css = read(DEFAULT_TOKENS).replace(
      /(\[data-theme="dark"\]\s*\{[\s\S]*?--muted-foreground:\s*)oklch\([^)]*\)/,
      "$1oklch(0.3 0 0)",
    );

    const { failing } = applyExceptions(engineReport({ [DEFAULT_TOKENS]: css }));

    expect(failing.some((r) => r.file === DEFAULT_TOKENS && r.mode === "dark")).toBe(true);
    expect(failing.some((r) => r.file === DEFAULT_TOKENS && r.mode === "light")).toBe(false);
  });

  it("catches a regression in the MIDDAG theme", () => {
    const file = "src/base/theme/themes/middag.css";
    const css = `${read(file)}
.dark .theme-middag,
[data-theme="dark"] .theme-middag { --muted-foreground: oklch(0.35 0.02 276); }`;

    const { failing } = applyExceptions(engineReport({ [file]: css }));

    expect(
      failing.some((r) => r.file === file && r.mode === "dark" && r.fg === "muted-foreground"),
    ).toBe(true);
  });

  it("fails on an exception whose pair passes again", () => {
    const report = engineReport();
    const exceptions: KnownException[] = [
      ...KNOWN_EXCEPTIONS,
      {
        file: DEFAULT_TOKENS,
        mode: "light",
        fg: "foreground",
        bg: "background",
        kind: "temporary",
        reason: "test",
      },
    ];

    const { stale } = applyExceptions(report, exceptions);

    expect(stale).toEqual([expect.objectContaining({ file: DEFAULT_TOKENS, fg: "foreground" })]);
  });

  it("measures the color that each alert variant gives its icon", () => {
    const source = read("src/primitives/reui/alert.tsx");
    const icons = [...source.matchAll(/^\s+(\w+):\s*"([^"]*\[&>svg\]:text-[^"]*)"/gm)].map(
      ([, variant, classes]) => [variant, /\[&>svg\]:text-([\w-]+)/.exec(classes)?.[1]],
    );
    const measured = UI_PAIRS.map(([fg, bg]) => `${fg} on ${bg}`);

    expect(icons.map(([variant]) => variant)).toEqual([
      "destructive",
      "info",
      "success",
      "warning",
    ]);
    for (const [variant, color] of icons) {
      expect(measured).toContain(`${color} on ${variant}/4@background`);
      expect(measured).toContain(`${color} on ${variant}/4@card`);
    }
  });
});
