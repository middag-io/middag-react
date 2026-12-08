#!/usr/bin/env node
/* global console, process */
/**
 * check-dist-remixicon.mjs — keeps Remix Icon out of the published build.
 *
 * `@remixicon/react` is a dev-only dependency pinned at 4.8.0, the last
 * Apache-2.0 release (4.9.0 and later ship under the "Remix Icon License
 * v1.0", which this Apache-2.0 library cannot redistribute). Only the ReUI
 * example gallery imports it, and tsconfig.build.json excludes that gallery.
 * This scan fails the build when anything from the package reaches dist-lib:
 *
 *  - the string `@remixicon` anywhere (an external import, a declaration, a
 *    source map, a license banner) or in a file path (a preserved module);
 *  - the class every Remix Icon component sets on its <svg>, the literal
 *    "remixicon " — what survives when the package is inlined and minified.
 *
 * The bare word `remixicon` is not enough: ReUI's IconPlaceholder accepts a
 * `remixicon` prop (an icon name it ignores) and is part of the build.
 *
 * Runs in CI after `npm run build`, and standalone via
 * `node scripts/check-dist-remixicon.mjs [dist-dir]` (defaults to dist-lib).
 */
import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Signatures of the package inside a built file. */
export const SIGNATURES = [
  { re: /@remixicon/, label: "the @remixicon package name" },
  { re: /["'`]remixicon ["'`]/, label: 'the "remixicon " class of a Remix Icon component' },
];

/** Recursively list files under dir as dist-relative POSIX paths. */
export function listDistFiles(dir, base = dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listDistFiles(abs, base));
    } else {
      out.push(relative(base, abs).split("\\").join("/"));
    }
  }
  return out;
}

/** Every file of dist that carries Remix Icon, with the signature found. */
export function findRemixicon(dist) {
  const findings = [];
  for (const path of listDistFiles(dist)) {
    if (path.includes("@remixicon")) {
      findings.push({ path, label: "a module path under @remixicon" });
      continue;
    }
    const content = readFileSync(join(dist, path), "utf8");
    for (const { re, label } of SIGNATURES) {
      if (re.test(content)) findings.push({ path, label });
    }
  }
  return findings;
}

/** Scan and throw when dist carries Remix Icon. */
export function checkDistRemixicon(dist) {
  const findings = findRemixicon(dist);
  if (findings.length) {
    const lines = findings.map((f) => `    ${f.path}  <- ${f.label}`);
    throw new Error(`dist-lib carries Remix Icon:\n${lines.join("\n")}`);
  }
}

// realpath both sides so symlinked invocations are still detected as direct CLI runs.
let isCli = false;
if (process.argv[1]) {
  try {
    isCli = realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    isCli = false;
  }
}
if (isCli) {
  const dist = resolve(
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..", "dist-lib"),
  );
  try {
    checkDistRemixicon(dist);
  } catch (err) {
    console.error(`✗ dist Remix Icon check FAILED — ${err.message}`);
    process.exit(1);
  }
  console.log(`✓ dist Remix Icon check OK (${dist}) — no @remixicon module in the build`);
}
