#!/usr/bin/env node
/* global console, process */
/**
 * pack-check.mjs — what `npm pack` would publish, installed by two consumers:
 *
 * - one with `@middag-io/react` alone: nothing brings Inertia, and a page
 *   renders over a connector of its own;
 * - one with `@middag-io/react-inertia` too: both entries load, are typed, and
 *   share the one copy of `@middag-io/react`.
 *
 * Run after `npm run build` and `npm run inertia:build`, from the root:
 *   node packages/react-inertia/scripts/pack-check.mjs
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO = resolve(PACKAGE, "..", "..");
const REQUIRED = ["README.md", "LICENSE", "dist/moodle.js", "dist/moodle.d.ts"].concat(
  "dist/wordpress.js",
  "dist/wordpress.d.ts",
);
const ALLOWED = /^(dist\/[\w-]+\.(js|d\.ts)|README\.md|LICENSE|package\.json)$/;

const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: "inherit" });
const manifestOf = (folder) => JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));

function pack(folder, into) {
  const out = execFileSync(
    "npm",
    ["pack", "--json", "--ignore-scripts", "--pack-destination", into],
    { cwd: folder, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  // npm <= 11 prints an array of packs; npm 12 an object keyed by package name.
  const parsed = JSON.parse(out);
  const [packed] = Array.isArray(parsed) ? parsed : Object.values(parsed);
  return { file: join(into, packed.filename), files: packed.files.map((f) => f.path) };
}

function consumer(work, name, packages, files) {
  const folder = join(work, name);
  mkdirSync(folder);
  const manifest = { name, private: true, type: "module" };
  writeFileSync(join(folder, "package.json"), JSON.stringify(manifest));
  writeFileSync(join(folder, ".npmrc"), "@middag-io:registry=https://registry.npmjs.org/\n");
  run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", ...packages], folder);
  for (const [file, text] of Object.entries(files)) writeFileSync(join(folder, file), text);
  return folder;
}

// The library draws in a browser: each page below gets the one of jsdom.
const BROWSER = `
import { createRequire } from "node:module";
const { JSDOM } = createRequire(${JSON.stringify(join(REPO, "package.json"))})("jsdom");
const { window } = new JSDOM('<div id="app"></div>', { url: "http://localhost/" });
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
window.performance.getEntriesByType = () => [];
globalThis.window = window;
for (const name of Object.getOwnPropertyNames(window)) {
  if (!(name in globalThis)) globalThis[name] = window[name];
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
`;

const PAGE = `${BROWSER}
const { act, createElement: h } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ContractPage, I18nProvider, TransportProvider, registerDefaults } = await import(
  "@middag-io/react"
);
registerDefaults();
const transport = { visit() {}, reload() {}, on: () => () => {} };
const block = { type: "metric_card", key: "m", data: { label: "Open", value: "SEEN" } };
const layout = { template: "stack", regions: { content: [block] } };
const contract = { version: "2", shell: "immersive", page: { key: "p", title: "Page" }, layout };
const page = { props: { contract, locale: "en" }, url: "/" };
const app = document.getElementById("app");
await act(() =>
  createRoot(app).render(
    h(TransportProvider, { transport, page }, h(I18nProvider, null, h(ContractPage, { contract }))),
  ),
);
if (!app.textContent.includes("SEEN")) throw new Error("no block on the page: " + app.innerHTML);
process.exit(0);
`;

const ENTRIES = `${BROWSER}
const { router } = await import("@middag-io/react");
const moodle = await import("@middag-io/react-inertia/moodle");
const wordpress = await import("@middag-io/react-inertia/wordpress");
for (const { connect, InertiaProvider } of [moodle, wordpress]) {
  if (typeof InertiaProvider !== "function") throw new Error("no provider");
  connect()();
}
// With one copy of @middag-io/react, its router has the transport of connect().
router.on("start", () => {})();
process.exit(0);
`;

const TYPES = `
import { createElement } from "react";
import { setTransport, type Transport } from "@middag-io/react";
import { connect, InertiaProvider, inertiaTransport } from "@middag-io/react-inertia/moodle";
import { connect as other } from "@middag-io/react-inertia/wordpress";
const stop: () => void = connect();
const transport: Transport = inertiaTransport;
setTransport(transport);
export const all = [stop, other, createElement(InertiaProvider, null, "text")];
// @ts-expect-error the connector is typed, and not any
connect(1);
`;

const problems = [];
const versions = [manifestOf(REPO).version, manifestOf(PACKAGE).version];
if (versions[0] !== versions[1]) problems.push(`the versions differ: ${versions.join(" and ")}`);
const asked = manifestOf(PACKAGE).peerDependencies["@middag-io/react"];
if (asked !== versions[1]) problems.push(`it asks for @middag-io/react ${asked}`);

const work = mkdtempSync(join(tmpdir(), "react-inertia-consumer-"));
try {
  const main = pack(REPO, work);
  const connector = pack(PACKAGE, work);
  for (const file of REQUIRED) {
    if (!connector.files.includes(file)) problems.push(`missing ${file}`);
  }
  for (const file of connector.files) {
    if (!ALLOWED.test(file)) problems.push(`unexpected file ${file}`);
  }

  const alone = consumer(work, "alone", [main.file, "react@19", "react-dom@19"], {
    "page.mjs": PAGE,
  });
  if (existsSync(join(alone, "node_modules", "@inertiajs"))) {
    problems.push("@middag-io/react alone installs Inertia");
  }
  run("node", ["page.mjs"], alone);

  const both = consumer(
    work,
    "both",
    [main.file, connector.file, "react@19", "react-dom@19", "@types/react@19"].concat(
      "@inertiajs/core@3",
      "@inertiajs/react@3",
    ),
    { "entries.mjs": ENTRIES, "types.ts": TYPES },
  );
  run("node", ["entries.mjs"], both);
  run(
    "node",
    [
      join(REPO, "node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--skipLibCheck",
    ].concat([
      "--target",
      "es2022",
      "--module",
      "esnext",
      "--moduleResolution",
      "bundler",
      "types.ts",
    ]),
    both,
  );
} catch (error) {
  problems.push(error instanceof Error ? error.message.split("\n")[0] : String(error));
} finally {
  rmSync(work, { recursive: true, force: true });
}

if (problems.length) {
  console.error("pack-check: @middag-io/react-inertia FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(`pack-check: @middag-io/react-inertia@${versions[1]} OK.`);
