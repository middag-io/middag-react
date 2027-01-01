/**
 * Named tokens from the design decisions (middag-react#209).
 *
 * Reads the theme files as text: the eight categorical chart colors exist in
 * every theme and mode and in both lists of the theme bridge, and the named
 * elevation, easing and selected-border tokens are declared where they resolve
 * per theme.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const THEME = path.resolve(__dirname, "../../src/base/theme");
const read = (file: string) => readFileSync(path.join(THEME, file), "utf8");

/** Body of the first rule whose selector list starts with `selector`. */
function block(css: string, selector: string): string {
  const start = css.indexOf(`${selector}`);
  if (start < 0) throw new Error(`no block for ${selector}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`unclosed block for ${selector}`);
}

const CHARTS = [1, 2, 3, 4, 5, 6, 7, 8];

describe("eight categorical chart colors", () => {
  it.each([
    ["tokens.css", ":root {"],
    ["tokens.css", ".dark,"],
    ["themes/classic.css", ".theme-classic {"],
    ["themes/classic.css", ".dark .theme-classic,"],
    ["themes/middag.css", ".theme-middag {"],
    ["themes/middag.css", ".dark .theme-middag,"],
  ])("%s %s declares --chart-1 to --chart-8", (file, selector) => {
    const body = block(read(file), selector);
    for (const n of CHARTS) expect(body).toMatch(new RegExp(`--chart-${n}:`));
  });

  it("maps all eight to Tailwind colors in both lists of the theme bridge", () => {
    const bridge = read("theme-bridge.css");
    for (const n of CHARTS) {
      const lines = bridge.match(new RegExp(`--color-chart-${n}: var\\(--chart-${n}\\);`, "g"));
      expect(lines, `--color-chart-${n}`).toHaveLength(2);
    }
  });

  it("maps all eight in the Tailwind theme of the shipped and host stylesheets", () => {
    const hostTheme = readFileSync(path.resolve(THEME, "../../theme.css"), "utf8");
    for (const css of [read("tailwind-theme.css"), hostTheme])
      for (const n of CHARTS) expect(css).toContain(`--color-chart-${n}: var(--chart-${n});`);
  });
});

describe("named elevation, easing and selected border", () => {
  const tokens = read("design-tokens.css");

  it("declares the elevation levels on every theme class, not only on :root", () => {
    const body = block(
      tokens,
      ':root,\n.theme-classic,\n.theme-middag,\n:where(.middag-root) [class*="theme-"],\n.middag-root {',
    );
    for (const level of ["sunken", "default", "raised", "overflow", "overlay"])
      expect(body).toMatch(new RegExp(`--elevation-${level}:`));
    expect(body).toMatch(/--border-selected:/);
  });

  it("names one easing curve per use", () => {
    for (const use of ["panel-enter", "modal", "popup", "exit"]) {
      expect(tokens).toMatch(new RegExp(`--ease-${use}: cubic-bezier\\(`));
      expect(tokens).toContain(`@utility ease-${use} {`);
    }
  });

  it("ships a utility per elevation level and the selected border", () => {
    for (const level of ["sunken", "default", "raised", "overflow", "overlay"])
      expect(tokens).toContain(`@utility shadow-${level} {`);
    expect(tokens).toContain("@utility border-selected {");
  });

  it("sets the content width to 1296px", () => {
    expect(block(read("tokens.css"), ":root {")).toContain("--content-max-width: 1296px;");
  });
});
