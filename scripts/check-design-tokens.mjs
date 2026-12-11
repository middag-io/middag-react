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
 * Scope: src/base (shells, blocks, partials, form, layouts). The ReUI
 * primitives (src/primitives/reui) are synced from upstream and the theme
 * files are where the token values live, so neither is checked.
 *
 * A line opts out with a comment that says why, on the line itself or on the
 * line just above it:
 *   // design-tokens-ignore: <reason>
 *
 * Usage: node scripts/check-design-tokens.mjs [--json]   (exit 1 on findings)
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN = [path.join(ROOT, "src/base")];
const SKIP_DIRS = new Set(["theme"]);
const EXT = /\.(ts|tsx)$/;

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
    why: "bare z-index; use z-sticky, z-dropdown, z-overlay, z-popover, z-modal or z-toast",
  },
  {
    id: "motion",
    re: new RegExp(START + VARIANT + String.raw`duration-(?:\d+|\[[^\]]+\])` + END, "g"),
    why: "bare duration; use duration-fast, duration-normal, duration-moderate or duration-slow",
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
  return findings;
}

function main() {
  const json = process.argv.includes("--json");
  const findings = SCAN.flatMap(files).flatMap((f) =>
    scanSource(readFileSync(f, "utf8"), path.relative(ROOT, f)),
  );
  if (json) {
    process.stdout.write(JSON.stringify(findings, null, 2) + "\n");
  } else if (findings.length) {
    for (const f of findings)
      console.error(`${f.file}:${f.line}  [${f.rule}] ${f.match} — ${f.why}`);
    console.error(`\n✗ design tokens: ${findings.length} finding(s).`);
  } else {
    console.log(
      "✓ design tokens: no fixed color, off-scale space, bare type, radius, layer or duration in src/base.",
    );
  }
  process.exit(findings.length ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
