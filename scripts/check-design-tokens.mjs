#!/usr/bin/env node
/**
 * check-design-tokens.mjs — design-token gate for the engine's own components.
 *
 * Enforces the MIDDAG design decisions that a reviewer cannot keep in their
 * head (docs-middag-ui › internal/ux/decisoes-de-design.md):
 *
 *   color    no fixed color in components: no hex / rgb() / hsl() / oklch()
 *            literal and no Tailwind palette color (bg-zinc-900, text-white…);
 *            colors come from the semantic tokens.
 *   space    padding, margin, gap and space-x/y only on the spacing scale
 *            (0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20 — 2px to 80px);
 *            no arbitrary value such as p-[13px].
 *   type     no bare font size (text-sm, text-[13px]) and no semibold: text
 *            uses the type-* styles, weights are 400 / 500 / 700.
 *   radius   no fixed radius (rounded-md, rounded-[5px]): rounded-small,
 *            rounded-medium, rounded-large or rounded-round.
 *   layer    no bare z-index (z-50, z-[51]): z-sticky … z-toast.
 *   motion   no bare duration (duration-150): duration-fast … duration-slow.
 *
 * Scope: src/base (shells, blocks, partials, form, layouts) in .ts/.tsx, and
 * the .css files of src/base (component-decisions.css and the Tailwind
 * mappings). The ReUI primitives (src/primitives/reui) are synced from
 * upstream, and the token definition files (tokens.css, design-tokens.css,
 * themes/*.css) are where the token values live, so none of them is checked.
 * Of src/tailwind.css, the entry of the compiled styles, only the colors are.
 *
 * In CSS the same rules read declaration values: no color literal, no length
 * literal in spacing, inset, radius, font size or box-shadow, no font-weight
 * number, no z-index number and no time literal in transitions and animations.
 * Structural measures (1px borders, fixed widths, rotations) stay allowed. A literal
 * as the fallback of var(--token, fallback) is allowed; zero is allowed.
 *
 * A line opts out with a comment that says why, on the line itself or on the
 * line just above it:
 *   // design-tokens-ignore: <reason>      (TS)
 *   /* design-tokens-ignore: <reason> *\/   (CSS)
 *
 * Usage: node scripts/check-design-tokens.mjs [--json]   (exit 1 on findings)
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN = [path.join(ROOT, "src/base")];
/** Compiled entry of the styles: only its colors are checked. */
const ENTRY_CSS = path.join(ROOT, "src/tailwind.css");
const SKIP_DIRS = new Set(["theme"]);
const EXT = /\.(ts|tsx)$/;
/** Token definition files: literals there ARE the token values. */
const CSS_DEFINITIONS = new Set(["tokens.css", "design-tokens.css"]);
const CSS_DEFINITION_DIRS = new Set(["themes"]);

const SCALE = new Set([
  "0",
  "0.5",
  "1",
  "1.5",
  "2",
  "3",
  "4",
  "5",
  "6",
  "8",
  "10",
  "12",
  "16",
  "20",
  "px",
]);
const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const COLOR_PREFIX =
  "bg|text|border|border-[trblxyse]|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|caret|accent|decoration|shadow";
const VARIANT = String.raw`(?:[\w\-\[\]=&@/.:'"()*~]+:)*`;
const END = String.raw`(?![\w\-\[])`;
const START = String.raw`(?<![\w\-\[/])`;

const RULES = [
  {
    id: "color",
    re: new RegExp(String.raw`#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(`, "g"),
    why: "fixed color; use a semantic token",
  },
  {
    id: "color",
    re: new RegExp(
      START +
        VARIANT +
        String.raw`(?:${COLOR_PREFIX})-(?:(?:${PALETTE})-\d{2,3}|white|black)(?:/\d+)?` +
        END,
      "g",
    ),
    why: "Tailwind palette color; use a semantic token (bg-muted, text-foreground…)",
  },
  {
    id: "space",
    re: new RegExp(
      START +
        VARIANT +
        String.raw`-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(\[[^\]]+\]|\d+(?:\.\d+)?)` +
        END,
      "g",
    ),
    why: "space off the scale; use 0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16 or 20",
    keep: (m) => {
      const v = m[1];
      // A token reference (p-[var(--content-padding)]) is on purpose.
      if (v.startsWith("[")) return !/^\[(?:-?calc\()?var\(--/.test(v);
      return !SCALE.has(v);
    },
  },
  {
    id: "type",
    re: new RegExp(
      START +
        VARIANT +
        String.raw`(?:text-(?:xs|sm|base|lg|xl|[2-9]xl)|text-\[[\d.]+(?:px|rem|em)\]|font-(?:semibold|thin|extralight|light|extrabold|black))` +
        END,
      "g",
    ),
    why: "bare font size or weight; use a type-* style and font-normal / font-medium / font-bold",
  },
  {
    id: "radius",
    re: new RegExp(
      START +
        VARIANT +
        String.raw`rounded(?:-[trblse]{1,2})?(?:-(?:xs|sm|md|lg|xl|[2-3]xl|full|\[[^\]]+\]))?` +
        END,
      "g",
    ),
    why: "fixed radius; use rounded-small, rounded-medium, rounded-large or rounded-round",
  },
  {
    id: "layer",
    re: new RegExp(START + VARIANT + String.raw`-?z-(?:\d+|\[[^\]]+\])` + END, "g"),
    why: "bare z-index; use z-sticky, z-dropdown, z-overlay, z-popover, z-modal, z-toast or z-command",
  },
  {
    id: "motion",
    re: new RegExp(START + VARIANT + String.raw`duration-(?:\d+|\[[^\]]+\])` + END, "g"),
    why: "bare duration; use duration-fast, duration-normal, duration-moderate or duration-slow",
  },
  {
    id: "motion",
    re: new RegExp(
      START + VARIANT + String.raw`animate-\[[^\]\s]*?_\d+(?:\.\d+)?m?s(?:_[^\]\s]*)?\]` + END,
      "g",
    ),
    why: "bare duration inside animate-[…]; use a duration token (var(--duration-*))",
  },
];

/** Only look inside string and template literals: class names live there. */
function literals(line) {
  const out = [];
  const re = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;
  for (const m of line.matchAll(re)) out.push({ text: m[1] ?? m[2] ?? m[3] ?? "", at: m.index });
  return out;
}

function files(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) out.push(...files(p));
    } else if (EXT.test(e.name) && !e.name.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

const ICON_SIZE_PROP = /<HugeiconsIcon\b[^>]*?\bsize=\{\s*\d+\s*\}/g;
const ICON_WHY = "icon sized by a number; use icon-xs, icon-sm, icon-md, icon-lg or icon-xl";

export function scanSource(source, file = "<input>") {
  const findings = [];
  const lines = source.split("\n");
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
    const ignore = /design-tokens-ignore:\s*\S/;
    if (ignore.test(line) || (i > 0 && ignore.test(lines[i - 1]))) return;
    for (const lit of literals(line)) {
      for (const rule of RULES) {
        for (const m of lit.text.matchAll(rule.re)) {
          if (rule.keep && !rule.keep(m)) continue;
          findings.push({ file, line: i + 1, rule: rule.id, match: m[0], why: rule.why });
        }
      }
    }
  });
  // An icon sized by a number (`<HugeiconsIcon size={14}>`, on one line or
  // several) instead of the icon scale (icon-xs … icon-xl).
  for (const m of source.matchAll(ICON_SIZE_PROP)) {
    const line = source.slice(0, m.index).split("\n").length;
    const ignore = /design-tokens-ignore:\s*\S/;
    if (ignore.test(lines[line - 1]) || (line > 1 && ignore.test(lines[line - 2]))) continue;
    const size = /size=\{\s*\d+\s*\}/.exec(m[0])[0];
    findings.push({ file, line, rule: "icon", match: size, why: ICON_WHY });
  }
  return findings;
}

function cssFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!CSS_DEFINITION_DIRS.has(e.name)) out.push(...cssFiles(p));
    } else if (e.name.endsWith(".css") && !CSS_DEFINITIONS.has(e.name)) out.push(p);
  }
  return out;
}

const CSS_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g;
const CSS_LENGTH = /(?<![\w.-])-?(?:\d*\.)?\d+(?:px|rem|em)\b/g;
const CSS_TIME = /(?<![\w.-])(?:\d*\.)?\d+(?:ms|s)\b/g;
const CSS_PROPS = [
  {
    id: "space",
    prop: /^(?:margin|padding|gap|row-gap|column-gap|inset|top|right|bottom|left)(?:-[a-z-]+)?$/,
    re: CSS_LENGTH,
    why: "length literal; use a spacing token (var(--space-*))",
  },
  {
    id: "radius",
    prop: /^border(?:-[a-z]+)*-radius$/,
    re: CSS_LENGTH,
    why: "radius literal; use a radius token",
  },
  {
    id: "type",
    prop: /^(?:font-size|line-height)$/,
    re: CSS_LENGTH,
    why: "font size literal; use the type-* tokens",
  },
  {
    id: "type",
    prop: /^font-weight$/,
    re: /^\s*\d+/g,
    why: "font weight number; use the weight tokens",
  },
  {
    id: "layer",
    prop: /^z-index$/,
    re: /^\s*-?\d+/g,
    why: "bare z-index; use a z-index token",
  },
  {
    id: "shadow",
    prop: /^box-shadow$/,
    re: CSS_LENGTH,
    why: "shadow literal; use an elevation token (var(--elevation-*))",
  },
  {
    id: "motion",
    prop: /^(?:transition|animation)(?:-duration|-delay)?$/,
    re: CSS_TIME,
    why: "time literal; use a duration token",
  },
];

/** Drop the fallback of var(--token, fallback): a token default is allowed. */
function withoutVarFallbacks(value) {
  let out = "";
  let i = 0;
  while (i < value.length) {
    const at = value.indexOf("var(", i);
    if (at < 0) {
      out += value.slice(i);
      break;
    }
    out += value.slice(i, at);
    // Skip the whole var(...) call, nested parentheses included.
    let depth = 0;
    let j = at;
    for (; j < value.length; j++) {
      if (value[j] === "(") depth++;
      else if (value[j] === ")" && --depth === 0) break;
    }
    out += "var()";
    i = j + 1;
  }
  return out;
}

export function scanCss(source, file = "<input>") {
  const findings = [];
  // Blank comments out but keep line breaks, so line numbers stay right; an
  // opt-out comment is read from the raw line.
  const raw = source.split("\n");
  const code = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).split("\n");
  const ignore = /design-tokens-ignore:\s*[^*\s]/;
  code.forEach((line, i) => {
    if (ignore.test(raw[i]) || (i > 0 && ignore.test(raw[i - 1]))) return;
    for (const decl of line.matchAll(/(?:^|[;{])\s*([a-z-]+)\s*:\s*([^;{}]*)/g)) {
      const prop = decl[1];
      if (prop.startsWith("--")) continue;
      const value = withoutVarFallbacks(decl[2].replace(/!important/, ""));
      for (const m of value.matchAll(CSS_COLOR))
        findings.push({
          file,
          line: i + 1,
          rule: "color",
          match: m[0],
          why: "fixed color; use a semantic token",
        });
      for (const rule of CSS_PROPS) {
        if (!rule.prop.test(prop)) continue;
        for (const m of value.matchAll(rule.re)) {
          if (/^\s*-?0+(?:\.0+)?[a-z]*$/.test(m[0])) continue; // zero is not a value choice
          findings.push({
            file,
            line: i + 1,
            rule: rule.id,
            match: `${prop}: ${m[0].trim()}`,
            why: rule.why,
          });
        }
      }
    }
  });
  return findings;
}

/** The colors only: the entry holds host rules, whose lengths are not on the scale. */
export function scanEntryCss(source, file = "<input>") {
  return scanCss(source, file).filter((f) => f.rule === "color");
}

function main() {
  const json = process.argv.includes("--json");
  const findings = [
    ...SCAN.flatMap(files).flatMap((f) =>
      scanSource(readFileSync(f, "utf8"), path.relative(ROOT, f)),
    ),
    ...SCAN.flatMap(cssFiles).flatMap((f) =>
      scanCss(readFileSync(f, "utf8"), path.relative(ROOT, f)),
    ),
    ...scanEntryCss(readFileSync(ENTRY_CSS, "utf8"), path.relative(ROOT, ENTRY_CSS)),
  ];
  if (json) {
    process.stdout.write(JSON.stringify(findings, null, 2) + "\n");
  } else if (findings.length) {
    for (const f of findings)
      console.error(`${f.file}:${f.line}  [${f.rule}] ${f.match} — ${f.why}`);
    console.error(`\n✗ design tokens: ${findings.length} finding(s).`);
  } else {
    console.log(
      "✓ design tokens: no fixed color, off-scale space, bare type, radius, layer or duration in src/base (.ts, .tsx and .css), and no fixed color in src/tailwind.css.",
    );
  }
  process.exit(findings.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
