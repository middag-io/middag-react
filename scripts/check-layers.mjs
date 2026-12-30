/**
 * Layer check (`npm run lint:layers`): a module of src/ imports only from its
 * own layer or from one below it. There is no list of exceptions: a module that
 * needs something from above is in the wrong place, or that something is.
 *
 * The order is LAYERS, from the lowest up. Two groups in one entry are side by
 * side, and may import each other. A file that fits no entry is a finding too,
 * so a new folder has to choose its place.
 *
 * Every form of import counts: types, `export … from`, `import()`,
 * `import("…").T`, `require()`. So does the package's own name, that the
 * TypeScript paths map to src/. A specifier of src/ that points at no file is a
 * finding. Styles, data and other assets have no layer. Outside the check: the
 * build plugin (build/), ambient types, and two forms that src/ does not use for
 * modules, `import.meta.glob` and triple-slash paths.
 */

import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The layers, from the lowest up. A path ends in "/" when it is a folder. */
export const LAYERS = [
  { name: "contracts", paths: ["contracts/"] },
  { name: "support", paths: ["lib/", "i18n/", "base/utils/", "assets/"] },
  // What any component may use: the registries, the providers, lazy loading.
  {
    name: "engine base",
    paths: [
      "engine/registries.ts",
      "engine/contract-version.ts",
      "engine/providers/",
      "engine/LazyBlock.tsx",
      "engine/EntityRoutes.tsx",
      "engine/HostSlot.tsx",
      "engine/PageLinks.tsx",
    ],
  },
  {
    name: "theme, hooks and context",
    paths: ["base/theme/", "base/hooks/", "base/context/", "hooks/"],
  },
  { name: "primitives", paths: ["primitives/"] },
  { name: "partials", paths: ["base/partials/"] },
  { name: "form", paths: ["base/form/"] },
  { name: "blocks", paths: ["base/blocks/"] },
  { name: "layouts", paths: ["base/layout/"] },
  { name: "shells", paths: ["base/shell/"] },
  // What puts the page together, and so knows every layer.
  {
    name: "engine assembly",
    paths: ["engine/ContractPage.tsx", "engine/register-defaults.ts", "engine/bootstrap.tsx"],
  },
  { name: "public entry", paths: ["index.ts"] },
];

/** Not part of the library that runs: the build plugin and ambient types. */
const OUTSIDE = ["build/", "@types/", "vite-env.d.ts"];

/** What only a connector imports: this package asks the port of lib/transport.ts. */
const CONNECTOR = /^(?:@inertiajs\/|@middag-io\/react-inertia(?:\/|$))/;

/** The packages of a connector that a manifest asks its consumer to install. */
export function connectorsAsked(manifest) {
  return ["dependencies", "peerDependencies", "optionalDependencies"].flatMap((kind) =>
    Object.keys(manifest[kind] ?? {})
      .filter((name) => CONNECTOR.test(name))
      .map((name) => `${kind}: ${name}`),
  );
}

const under = (file, p) => (p.endsWith("/") ? file.startsWith(p) : file === p);

/** Position of a file of src/ in LAYERS, or -1. */
export function layerOf(file) {
  return LAYERS.findIndex((layer) => layer.paths.some((p) => under(file, p)));
}

/** Every specifier a source imports from, with its position. */
export function importsOf(source, file = "a.tsx") {
  const kind = file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false, kind);
  const found = [];
  const add = (node) => {
    if (node && ts.isStringLiteralLike(node)) {
      const at = root.getLineAndCharacterOfPosition(node.getStart(root));
      found.push({ specifier: node.text, line: at.line + 1 });
    }
  };
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
    else if (ts.isExternalModuleReference(node)) add(node.expression);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      add(node.argument.literal);
    else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    )
      add(node.arguments[0]);
    ts.forEachChild(node, visit);
  };
  visit(root);
  return found;
}

/**
 * Findings of one source. `file` is relative to src/. `resolve` gives the file
 * of src/ a specifier points at, null when it is a package or an asset, and
 * undefined when it should be in src/ and is not.
 */
export function scanLayers(source, file, resolve) {
  if (OUTSIDE.some((p) => under(file, p))) return [];
  const from = layerOf(file);
  if (from === -1) {
    return [
      { file, line: 1, why: "the file is in no layer; place it, or add its folder to LAYERS" },
    ];
  }
  const findings = [];
  for (const { specifier, line } of importsOf(source, file)) {
    if (CONNECTOR.test(specifier)) {
      findings.push({
        file,
        line,
        why: `imports ${specifier}: only a connector knows who carries the visits; use @/lib/transport`,
      });
      continue;
    }
    const target = resolve(specifier, file);
    if (target === null) continue;
    if (target === undefined) {
      findings.push({ file, line, why: `imports ${specifier}, that is no file of src/` });
      continue;
    }
    const to = layerOf(target);
    if (to <= from && to !== -1) continue;
    findings.push({
      file,
      line,
      why:
        to === -1
          ? `imports ${target}, that is in no layer`
          : `${LAYERS[from].name} imports ${target}, of a layer above (${LAYERS[to].name})`,
    });
  }
  return findings;
}

const PACKAGE = "@middag-io/react";

/** A file that is not a module: styles, data, pictures, and Vite queries such as `?url`. */
const ASSET =
  /\.(?:css|json|svg|png|jpe?g|webp|gif|txt|woff2?|lottie)(?:\?.*)?$|\?(?:url|raw|inline)$/;

/** The resolver of `scanLayers` over a real src folder. */
export function resolveIn(src) {
  return (specifier, file) => {
    if (ASSET.test(specifier)) return null;
    // Through its own name a module reaches the public entry, that is on top.
    if (specifier === PACKAGE || specifier.startsWith(`${PACKAGE}/`)) return "index.ts";

    let base;
    if (specifier.startsWith("@/")) base = path.join(src, specifier.slice(2));
    else if (specifier.startsWith(".")) base = path.resolve(src, path.dirname(file), specifier);
    else return null;

    const bases = [base, base.replace(/\.js$/, ""), base.replace(/\.jsx$/, "")];
    for (const b of bases) {
      for (const end of ["", ".ts", ".tsx", ".d.ts", "/index.ts", "/index.tsx"]) {
        const p = b + end;
        if (/\.tsx?$/.test(p) && existsSync(p) && statSync(p).isFile()) {
          return path.relative(src, p).split(path.sep).join("/");
        }
      }
    }
    return undefined;
  };
}

export function scanTree(src) {
  const resolve = resolveIn(src);
  return readdirSync(src, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.tsx?$/.test(e.name))
    .map((e) => path.relative(src, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .sort()
    .flatMap((file) => scanLayers(readFileSync(path.join(src, file), "utf8"), file, resolve));
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  const findings = scanTree(path.join(ROOT, "src"));
  const asked = connectorsAsked(manifest);
  for (const a of asked) console.error(`package.json  ${a}: a connector is a package of its own`);
  for (const f of findings) console.error(`src/${f.file}:${f.line}  ${f.why}`);
  if (findings.length + asked.length) {
    console.error(`\n✗ layers: ${findings.length + asked.length} finding(s).`);
    process.exit(1);
  }
  console.log(
    "✓ layers: every module of src imports only from its own layer or from one below, and none a connector.",
  );
}
