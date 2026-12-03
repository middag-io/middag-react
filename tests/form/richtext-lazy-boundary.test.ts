// @vitest-environment node
/**
 * The rich-text editor stays in its own lazy chunk.
 *
 * Lexical may be imported only by the rich-text field and its HTML module, and
 * `FormField` may reach them only through a dynamic import. Neither file may
 * write HTML strings to the DOM.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "src");

const LEXICAL_FILES = [
  "src/base/form/fields/RichTextField.tsx",
  "src/base/form/fields/richtext-html.ts",
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const LEXICAL_IMPORT = /(?:from\s*|import\s*\(\s*|import\s+)["'](?:lexical|@lexical\/[^"']+)["']/;

describe("rich-text lazy boundary", () => {
  it("imports Lexical only from the rich-text field files", () => {
    const importers = sourceFiles(SRC)
      .filter((path) => LEXICAL_IMPORT.test(readFileSync(path, "utf8")))
      .map((path) => relative(ROOT, path))
      .sort();
    expect(importers).toEqual([...LEXICAL_FILES].sort());
  });

  it("reaches the rich-text field from FormField only through a dynamic import", () => {
    const formField = readFileSync(join(SRC, "base/form/FormField.tsx"), "utf8");
    expect(formField).toMatch(/import\(\s*["']@\/base\/form\/fields\/RichTextField["']\s*\)/);
    expect(formField).not.toMatch(/from\s*["'][^"']*RichTextField["']/);
    expect(formField).not.toMatch(/from\s*["'][^"']*richtext-html["']/);

    const importers = sourceFiles(SRC)
      .filter((path) => !LEXICAL_FILES.includes(relative(ROOT, path)))
      .filter((path) =>
        /from\s*["'][^"']*(RichTextField|richtext-html)["']/.test(readFileSync(path, "utf8")),
      )
      .map((path) => relative(ROOT, path));
    expect(importers).toEqual([]);
  });

  it("never writes HTML strings to the DOM", () => {
    for (const file of LEXICAL_FILES) {
      const source = readFileSync(join(ROOT, file), "utf8");
      expect(source, file).not.toMatch(/innerHTML|dangerouslySetInnerHTML|outerHTML/);
    }
  });
});
