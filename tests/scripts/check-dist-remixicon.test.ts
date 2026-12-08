/**
 * Remix Icon must not reach dist-lib: 4.9.0 and later are not Apache-2.0, and
 * the pinned 4.8.0 is a dev-only dependency of the example gallery. CI runs
 * check-dist-remixicon.mjs over the real build; this suite pins what it
 * detects against disposable fixture builds.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { checkDistRemixicon, findRemixicon } from "../../scripts/check-dist-remixicon.mjs";

const SCRIPT = path.resolve(__dirname, "../../scripts/check-dist-remixicon.mjs");

const tmpDirs: string[] = [];

function makeDist(files: Record<string, string>): string {
  const dist = mkdtempSync(path.join(tmpdir(), "dist-lib-"));
  tmpDirs.push(dist);
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dist, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dist;
}

afterEach(() => {
  while (tmpDirs.length) rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

const CLEAN_DIST = {
  "middag-react.js": 'import t from"react";export const A=1;',
  // IconPlaceholder takes a `remixicon` prop and ships: the bare word is fine.
  "primitives/reui/icon-placeholder.js":
    "function IconPlaceholder({ lucide, remixicon: _remixicon, className }) {}",
  "primitives/reui/icon-placeholder.d.ts": "remixicon?: string;",
};

describe("findRemixicon — Remix Icon signatures in a build", () => {
  it("passes a build without Remix Icon, the IconPlaceholder prop included", () => {
    const dist = makeDist(CLEAN_DIST);
    expect(findRemixicon(dist)).toEqual([]);
    expect(() => checkDistRemixicon(dist)).not.toThrow();
  });

  it("flags an external import of the package", () => {
    const dist = makeDist({
      ...CLEAN_DIST,
      "primitives/reui/button.js": 'import { RiAddLine } from "@remixicon/react";',
    });
    expect(findRemixicon(dist).map((f) => f.path)).toEqual(["primitives/reui/button.js"]);
  });

  it("flags a component inlined and minified, by the class it sets on its svg", () => {
    const dist = makeDist({
      ...CLEAN_DIST,
      "middag-react.js":
        'const s=({className:l,...i})=>t.createElement("svg",{...i,className:"remixicon "+(l||"")});',
    });
    expect(findRemixicon(dist).map((f) => f.path)).toEqual(["middag-react.js"]);
  });

  it("flags a preserved module under @remixicon", () => {
    const dist = makeDist({
      ...CLEAN_DIST,
      "node_modules/@remixicon/react/index.js": "export {};",
    });
    expect(findRemixicon(dist)[0].path).toBe("node_modules/@remixicon/react/index.js");
  });
});

describe("CLI gate", () => {
  it("exits 0 on a clean build", () => {
    const dist = makeDist(CLEAN_DIST);
    const out = execFileSync(process.execPath, [SCRIPT, dist], { encoding: "utf8" });
    expect(out).toContain("check OK");
  });

  it("exits non-zero and names the file that carries Remix Icon", () => {
    const dist = makeDist({
      ...CLEAN_DIST,
      "index.d.ts": 'export { RiAddLine } from "@remixicon/react";',
    });
    expect(() => execFileSync(process.execPath, [SCRIPT, dist], { encoding: "utf8" })).toThrow(
      /index\.d\.ts/,
    );
  });
});
