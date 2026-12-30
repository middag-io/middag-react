/**
 * Layer check (scripts/check-layers.mjs).
 *
 * A module of src/ imports only from its own layer or from one below it. The
 * check itself is pinned on samples, and the real tree must have no finding.
 */

import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  connectorsAsked,
  layerOf,
  LAYERS,
  resolveIn,
  scanLayers,
  scanTree,
} from "../../scripts/check-layers.mjs";

const SRC = path.resolve(import.meta.dirname, "../../src");

/** Resolves "@/x" to "x.ts", with no file system. */
const resolve = (specifier: string) =>
  specifier.startsWith("@/") ? `${specifier.slice(2)}.ts` : null;

const scan = (file: string, source: string) => scanLayers(source, file, resolve).map((f) => f.why);

describe("check-layers", () => {
  it("accepts an import from the same layer, from one below and from a package", () => {
    expect(
      scan(
        "base/blocks/A.tsx",
        `import { b } from "@/base/blocks/B";
         import { c } from "@/base/partials/C";
         import { d } from "@/engine/providers/D";
         import { useState } from "react";`,
      ),
    ).toEqual([]);
  });

  it("flags every form of import from a layer above", () => {
    for (const line of [
      `import { b } from "@/base/shell/B";`,
      `import type { B } from "@/base/shell/B";`,
      `import "@/base/shell/B";`,
      `export { b } from "@/base/shell/B";`,
      `export * from "@/base/shell/B";`,
      `export * as b from "@/base/shell/B";`,
      `export type * as b from "@/base/shell/B";`,
      `const b = () => import("@/base/shell/B");`,
      `type B = import("@/base/shell/B").B;`,
      `const b = require("@/base/shell/B");`,
      // A regular expression with one backtick does not hide what comes after it.
      'const r = /`+/; const b = () => import("@/base/shell/B");',
    ]) {
      expect(scan("base/partials/A.tsx", line), line).toEqual([
        "partials imports base/shell/B.ts, of a layer above (shells)",
      ]);
    }
  });

  it("flags a connector in the main package, in every form and in every folder", () => {
    for (const line of [
      `import { router } from "@inertiajs/core";`,
      `import type { Page } from "@inertiajs/core";`,
      `export { Link } from "@inertiajs/react";`,
      `const inertia = () => import("@inertiajs/react");`,
      `import { connect } from "@middag-io/react-inertia/moodle";`,
    ]) {
      expect(scan("base/partials/A.tsx", line), line).toEqual([
        expect.stringContaining("only a connector knows who carries the visits"),
      ]);
    }
    expect(scan("lib/a.ts", `import x from "@inertiajs-like/core";`)).toEqual([]);
  });

  it("flags a manifest that asks for a connector", () => {
    expect(
      connectorsAsked({
        dependencies: { react: "1" },
        peerDependencies: { "@inertiajs/react": "3" },
        optionalDependencies: { "@middag-io/react-inertia": "2" },
        devDependencies: { "@inertiajs/core": "3" },
      }),
    ).toEqual([
      "peerDependencies: @inertiajs/react",
      "optionalDependencies: @middag-io/react-inertia",
    ]);
  });

  it("keeps the assembly of the engine above the blocks, and its base below", () => {
    expect(layerOf("engine/registries.ts")).toBeLessThan(layerOf("primitives/reui/button.tsx"));
    expect(layerOf("engine/ContractPage.tsx")).toBeGreaterThan(layerOf("base/shell/X.tsx"));
    expect(scan("base/blocks/A.tsx", `import "@/engine/register-defaults";`)).toHaveLength(1);
  });

  it("gives the line of the import", () => {
    const [finding] = scanLayers(`\n\nimport "@/base/shell/B";`, "lib/a.ts", resolve);
    expect(finding.line).toBe(3);
  });

  it("flags a file that is in no layer, and an import of one", () => {
    expect(scan("widgets/A.ts", "")).toEqual([
      "the file is in no layer; place it, or add its folder to LAYERS",
    ]);
    expect(scan("index.ts", `import "@/widgets/A";`)).toEqual([
      "imports widgets/A.ts, that is in no layer",
    ]);
  });

  it("names only paths that exist, once each", () => {
    const files = readdirSync(SRC, { recursive: true, withFileTypes: true }).map((e) =>
      path.relative(SRC, path.join(e.parentPath, e.name)).split(path.sep).join("/"),
    );
    const paths = LAYERS.flatMap((layer) => layer.paths);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.filter((p) => !files.includes(p.replace(/\/$/, "")))).toEqual([]);
  });

  it("finds nothing in src/", () => {
    expect(scanTree(SRC)).toEqual([]);
  });
});

describe("check-layers on a folder", () => {
  let src = "";
  afterEach(() => rmSync(src, { recursive: true, force: true }));

  function tree(files: Record<string, string>): string {
    src = mkdtempSync(path.join(tmpdir(), "layers-"));
    for (const [file, source] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(src, file)), { recursive: true });
      writeFileSync(path.join(src, file), source);
    }
    return src;
  }

  it("finds the file behind each kind of specifier", () => {
    const resolveFile = resolveIn(
      tree({ "base/shell/B.tsx": "", "base/partials/C/index.tsx": "", "lib/d.ts": "" }),
    );
    const from = "base/partials/A.tsx";

    expect(resolveFile("@/base/shell/B", from)).toBe("base/shell/B.tsx");
    expect(resolveFile("../shell/B", from)).toBe("base/shell/B.tsx");
    expect(resolveFile("@/base/shell/B.js", from)).toBe("base/shell/B.tsx");
    expect(resolveFile("./C", from)).toBe("base/partials/C/index.tsx");
    expect(resolveFile("@/lib/d", from)).toBe("lib/d.ts");
    // Its own name is the public entry, whatever the subpath.
    expect(resolveFile("@middag-io/react", from)).toBe("index.ts");
    expect(resolveFile("@middag-io/react/shell/B", from)).toBe("index.ts");
    // Packages and assets have no layer.
    expect(resolveFile("react", from)).toBeNull();
    expect(resolveFile("@middag-io/react-pro", from)).toBeNull();
    expect(resolveFile("./style.css", from)).toBeNull();
    // A file that does not exist is not the same as a package.
    expect(resolveFile("@/base/shell/Gone", from)).toBeUndefined();
  });

  it("reports what is wrong, with the file and the line", () => {
    const found = scanTree(
      tree({
        "base/shell/B.tsx": `import "@/lib/d";`,
        "base/partials/A.tsx": `import "react";\nimport "../shell/B";\nimport "@/lib/gone";`,
        "lib/d.ts": `export * as all from "@middag-io/react";`,
        "index.ts": `export * from "@/base/shell/B";`,
        "build/plugin.ts": `import "@/base/shell/B";`,
      }),
    );
    expect(found).toEqual([
      {
        file: "base/partials/A.tsx",
        line: 2,
        why: "partials imports base/shell/B.tsx, of a layer above (shells)",
      },
      { file: "base/partials/A.tsx", line: 3, why: "imports @/lib/gone, that is no file of src/" },
      {
        file: "lib/d.ts",
        line: 1,
        why: "support imports index.ts, of a layer above (public entry)",
      },
    ]);
  });
});
