#!/usr/bin/env node
/**
 * Public surface gate.
 *
 * The published packages of the version family declare what is public in
 * API-STABILITY.md; this script records that surface in api-surface.json and
 * refuses a change to it that the snapshot does not carry. A pull request that
 * adds, removes or reshapes a public export updates the snapshot in the same
 * commit, so the diff states the change and review can weigh it against the
 * promise of the family: from 2.0.0 a MINOR only adds, and a break
 * waits for the next MAJOR.
 *
 *   node scripts/check-api-surface.mjs            check; exit 1 on drift
 *   node scripts/check-api-surface.mjs --update   rewrite api-surface.json
 *
 * It reads the sources, not a build, so it runs in the static-check job.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SNAPSHOT = join(ROOT, "api-surface.json");

/**
 * The entry points of each package of the version family, mapped from the
 * "exports" of its package.json to the source each one is built from.
 * `wildcards` are subpaths that resolve file by file and are not supported
 * surface: the snapshot lists what they resolve to, without a signature
 * (API-STABILITY.md, "Subpaths that resolve file by file"). `./reui/*` is
 * supported, so each of its modules is an entry with signatures.
 */
/**
 * `<subpath>/<module>` → source, for every .ts/.tsx module of a directory and
 * its subdirectories (a subpath pattern's `*` matches across `/`).
 */
function moduleEntries(subpath, dir, prefix = "") {
  const out = [];
  for (const e of readdirSync(join(ROOT, dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...Object.entries(moduleEntries(subpath, dir, rel)));
    else if (/\.tsx?$/.test(e.name) && !e.name.endsWith(".d.ts"))
      out.push([`${subpath}/${rel.replace(/\.tsx?$/, "")}`, `${dir}/${rel}`]);
  }
  return Object.fromEntries(out.sort(([a], [b]) => a.localeCompare(b)));
}

const PACKAGES = [
  {
    name: "@middag-io/react",
    manifest: "package.json",
    tsconfig: "tsconfig.json",
    entries: {
      ".": "src/index.ts",
      "./vite/css-isolate": "src/build/vite-plugin-css-isolate.ts",
      "./utils/storage": "src/base/utils/storage.ts",
      "./utils/icons": "src/base/utils/icons.ts",
      "./utils/icon-registry": "src/base/utils/icon-registry.ts",
      "./utils/table-query": "src/base/utils/table-query.ts",
      "./theme/host-layout-detector": "src/base/theme/host-layout-detector.ts",
      "./theme/appearance": "src/base/theme/appearance.ts",
      "./theme/theme-context": "src/base/theme/theme-context.tsx",
      // `./reui/*` is supported surface (middag-react#222): every module of
      // the directory is an entry with its signatures.
      ...moduleEntries("./reui", "src/primitives/reui"),
    },
    wildcards: {
      "./schemas/*.json": "docs/public/schemas",
    },
  },
  {
    name: "@middag-io/ui-contracts",
    manifest: "packages/contracts/package.json",
    tsconfig: "packages/contracts/tsconfig.json",
    entries: {
      ".": "packages/contracts/src/generated/index.ts",
      "./types": "packages/contracts/src/generated/types.ts",
      "./meta": "packages/contracts/src/generated/meta.ts",
    },
    wildcards: {
      "./schemas/*.json": "packages/contracts/schema",
    },
  },
  {
    name: "@middag-io/react-inertia",
    manifest: "packages/react-inertia/package.json",
    tsconfig: "packages/react-inertia/tsconfig.json",
    entries: {
      "./moodle": "packages/react-inertia/src/moodle.ts",
      "./wordpress": "packages/react-inertia/src/wordpress.ts",
    },
    wildcards: {},
  },
];

const FORMAT = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.WriteArrayAsGenericType;

/**
 * The checker names a type it cannot reach by a quoted absolute path
 * (`import("/abs/path/to/module").Thing`). That path is the checkout's, so it
 * would make the snapshot machine-specific: rewrite it to the repository
 * path, which is the same everywhere.
 */
function stripAbsolutePaths(text) {
  return text.replaceAll(/import\("([^"]+)"\)/g, (whole, path) => {
    if (!path.startsWith("/")) return whole;
    const rel = relative(ROOT, path);
    return rel.startsWith("..") ? whole : `import("${rel}")`;
  });
}

function loadOptions(tsconfigPath) {
  const full = join(ROOT, tsconfigPath);
  const read = ts.readConfigFile(full, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(full));
  return { ...parsed.options, noEmit: true, skipLibCheck: true };
}

function kindOf(symbol) {
  const f = symbol.getFlags();
  if (f & ts.SymbolFlags.Class) return "class";
  if (f & ts.SymbolFlags.Interface) return "interface";
  if (f & ts.SymbolFlags.TypeAlias) return "type";
  if (f & ts.SymbolFlags.RegularEnum || f & ts.SymbolFlags.ConstEnum) return "enum";
  if (f & ts.SymbolFlags.Function) return "function";
  if (f & ts.SymbolFlags.Variable) return "const";
  if (f & ts.SymbolFlags.Module) return "namespace";
  return "value";
}

/** A stable one-line rendering of what the export is, for the snapshot diff. */
function signatureOf(symbol, checker) {
  const declaration = symbol.declarations?.[0];
  const kind = kindOf(symbol);

  if (kind === "interface" || kind === "class") {
    // Own members only, plus what the type extends, written as the source
    // writes it. Expanding an inherited React.ComponentProps<"span"> would
    // put every HTML and ARIA attribute in the snapshot, so a bump of
    // @types/react would churn a surface this repository did not change.
    // What the type extends IS recorded, so swapping the base type shows.
    const heritage = [];
    const members = [];
    for (const decl of symbol.declarations ?? []) {
      if (!ts.isInterfaceDeclaration(decl) && !ts.isClassDeclaration(decl)) continue;
      for (const clause of decl.heritageClauses ?? []) {
        const keyword = clause.token === ts.SyntaxKind.ExtendsKeyword ? "extends" : "implements";
        for (const t of clause.types) heritage.push(`${keyword} ${t.getText()}`);
      }
      for (const member of decl.members) {
        if (member.name && ts.isPrivateIdentifier(member.name)) continue;
        const modifiers = ts.getCombinedModifierFlags(member);
        if (modifiers & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) continue;
        const name = member.name ? member.name.getText() : "";
        const optional = member.questionToken ? "?" : "";
        const type = checker.getTypeAtLocation(member);
        const calls = checker.getSignaturesOfType(type, ts.SignatureKind.Call);
        if (name && calls.length > 0 && !ts.isPropertySignature(member)) {
          // signatureToString already yields "(a: string): void", so the name
          // and the optional marker prefix it directly.
          members.push(`${name}${optional}${checker.signatureToString(calls[0], member, FORMAT)}`);
        } else if (name) {
          members.push(`${name}${optional}: ${checker.typeToString(type, member, FORMAT)}`);
        } else {
          members.push(member.getText().replace(/\s+/g, " ").replace(/;$/, ""));
        }
      }
    }
    return [...heritage.sort(), ...members.sort()].join("; ");
  }

  if (kind === "enum") {
    const type = checker.getDeclaredTypeOfSymbol(symbol);
    return checker
      .getPropertiesOfType(type)
      .map((p) => p.getName())
      .sort()
      .join(" | ");
  }

  if (kind === "type") {
    const type = checker.getDeclaredTypeOfSymbol(symbol);
    return checker.typeToString(type, declaration, FORMAT | ts.TypeFormatFlags.InTypeAlias);
  }

  if (!declaration) return "";
  const type = checker.getTypeOfSymbolAtLocation(symbol, declaration);
  const calls = checker.getSignaturesOfType(type, ts.SignatureKind.Call);
  if (calls.length > 0) {
    return calls
      .map((s) => checker.signatureToString(s, declaration, FORMAT))
      .sort()
      .join(" & ");
  }
  return checker.typeToString(type, declaration, FORMAT);
}

function surfaceOfEntry(program, checker, sourcePath) {
  const source = program.getSourceFile(join(ROOT, sourcePath));
  if (!source) throw new Error(`entry not in the program: ${sourcePath}`);
  const moduleSymbol = checker.getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(`entry exports nothing: ${sourcePath}`);

  const out = {};
  for (const exported of checker.getExportsOfModule(moduleSymbol)) {
    const symbol =
      exported.getFlags() & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
    out[exported.getName()] = {
      kind: kindOf(symbol),
      signature: stripAbsolutePaths(signatureOf(symbol, checker)),
    };
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function wildcardMembers(dir) {
  const full = join(ROOT, dir);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .sort();
}

function build() {
  const snapshot = {
    $comment:
      "Generated by scripts/check-api-surface.mjs. The public surface of the packages in the MIDDAG library version family. Update it with `npm run api:update` in the same commit as the change it records; what the surface promises is API-STABILITY.md.",
    packages: {},
  };

  for (const pkg of PACKAGES) {
    const manifest = JSON.parse(readFileSync(join(ROOT, pkg.manifest), "utf8"));
    const options = loadOptions(pkg.tsconfig);
    const rootNames = Object.values(pkg.entries).map((p) => join(ROOT, p));
    const program = ts.createProgram({ rootNames, options });
    const checker = program.getTypeChecker();

    const entries = {};
    for (const [subpath, sourcePath] of Object.entries(pkg.entries)) {
      entries[subpath] = {
        source: sourcePath,
        exports: surfaceOfEntry(program, checker, sourcePath),
      };
    }

    const wildcards = {};
    for (const [subpath, dir] of Object.entries(pkg.wildcards)) {
      wildcards[subpath] = { directory: dir, resolves: wildcardMembers(dir) };
    }

    snapshot.packages[pkg.name] = {
      exports: manifest.exports,
      files: manifest.files,
      entries,
      unsupportedWildcards: wildcards,
    };
  }
  return snapshot;
}

const update = process.argv.includes("--update");
const built = build();
const text = JSON.stringify(built, null, 2) + "\n";

if (update) {
  writeFileSync(SNAPSHOT, text);
  console.log(`api-surface.json written (${text.length} bytes).`);
  process.exit(0);
}

if (!existsSync(SNAPSHOT)) {
  console.error("api-surface.json is missing. Run `npm run api:update`.");
  process.exit(1);
}

const current = readFileSync(SNAPSHOT, "utf8");
if (current === text) {
  console.log("Public surface matches api-surface.json.");
  process.exit(0);
}

console.error(
  [
    "The public surface changed and api-surface.json does not record it.",
    "",
    "Run `npm run api:update` and commit the snapshot together with the change,",
    "then say in the pull request what moved. From 2.0.0 a MINOR may only add to",
    "the surface and a break waits for the next MAJOR of the family.",
    "",
  ].join("\n"),
);
process.exit(1);
