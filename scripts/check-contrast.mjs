#!/usr/bin/env node
/**
 * check-contrast.mjs — WCAG contrast gate for the theme tokens.
 *
 * Reads the light and dark token blocks of the default tokens
 * (src/base/theme/tokens.css) and of every named theme in src/base/theme/themes/
 * (measured on top of the defaults). The blocks are found from their selectors:
 * `:root` or `.theme-<name>` for light, the same under `.dark` or
 * `[data-theme="dark"]` for dark. It resolves every color (`oklch()`, hex,
 * `var(--token)`) to sRGB
 * and measures the WCAG 2.x contrast ratio of each text/background pair the
 * library actually renders. Text pairs must reach 4.5:1 (AA, normal text);
 * non-text UI pairs (focus ring, input border) must reach 3:1 (WCAG 1.4.11).
 *
 * Pairs may be plain tokens or derived colors:
 *   - "token"                 the token value
 *   - "token/10@surface"      the token at 10% alpha composited on `surface`
 *                             (Tailwind `bg-token/10` over that surface)
 *   - "mix(a,b,40)"           color-mix(in oklab, a, b 40%)
 *
 * Known failures are listed in KNOWN_EXCEPTIONS, each with its reason; the gate
 * fails on an unlisted failing pair and on a listed pair that passes again.
 *
 * Usage:
 *   node scripts/check-contrast.mjs [tokens.css ...] [--json]
 * Exits 1 when an unlisted pair is below its minimum or an exception is stale.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_TOKENS = "src/base/theme/tokens.css";
export const THEMES_DIR = "src/base/theme/themes";

/** The token file plus every named theme of the engine, so a new theme is measured too. */
export function defaultTargets(root) {
  const themes = readdirSync(path.resolve(root, THEMES_DIR))
    .filter((file) => file.endsWith(".css"))
    .sort()
    .map((file) => `${THEMES_DIR}/${file}`);
  return [DEFAULT_TOKENS, ...themes];
}
export const TEXT_MIN = 4.5;
export const UI_MIN = 3;

/**
 * Text pairs: [foreground, background, modes?]. A pair is measured in light
 * and dark mode unless `modes` limits it. Keep this list in sync with the
 * utilities the components use.
 */
export const TEXT_PAIRS = [
  // Canvas and overlays
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  // Muted text on every surface it is rendered on
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["muted-foreground", "popover"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "sidebar"],
  // ... and on the interactive surfaces under it: hovered and selected table
  // rows, hovered menu items
  ["muted-foreground", "sidebar-hover"],
  ["muted-foreground", "info-subtle"],
  ["muted-foreground", "accent"],
  ["muted-foreground", "secondary"],
  ["secondary-foreground", "secondary"],
  ["secondary-foreground", "background"],
  ["accent-foreground", "accent"],
  // Solid fills (buttons, solid badges)
  ["primary-foreground", "primary"],
  ["destructive-foreground", "destructive"],
  ["success-foreground", "success"],
  ["warning-foreground", "warning"],
  ["info-foreground", "info"],
  ["invert-foreground", "invert"],
  // Sidebar
  ["sidebar-foreground", "sidebar"],
  ["sidebar-primary-foreground", "sidebar-primary"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  // Muted text (group labels, hints) on the hovered or active sidebar item
  ["muted-foreground", "sidebar-accent"],
  // Status text (`text-{status}-text`): status pills, annotated cells, badge
  // `*-light` (tinted fill: `/10`, `dark:/20`) and `*-outline` variants
  // (`bg-background`, `dark:bg-input/30`).
  ...["success", "warning", "info", "destructive"].flatMap((status) => [
    [`${status}-text`, "background"],
    [`${status}-text`, "card"],
    [`${status}-text`, `${status}-subtle`],
    [`${status}-text`, `${status}/10@background`, ["light"]],
    [`${status}-text`, `${status}/20@background`, ["dark"]],
    [`${status}-text`, "input/30@background", ["dark"]],
  ]),
  // Primary, destructive and invert as plain text (links, error messages) and
  // the badge `primary-light` and `invert-outline` variants.
  ["primary", "background"],
  ["primary", "card"],
  ["primary", "primary/10@background"],
  ["invert", "background"],
  ["invert", "input/30@background", ["dark"]],
  ["destructive", "background"],
  ["destructive", "card"],
];

/**
 * Non-text UI pairs (WCAG 1.4.11, 3:1): the focus ring, and the `border-input`
 * outline that marks a form control's bounds on the canvas and inside cards.
 */
export const UI_PAIRS = [
  ["ring", "background"],
  ["input", "background"],
  ["input", "card"],
  // Icon of each `Alert` variant on its own tinted fill.
  ...[
    ["destructive", "destructive"],
    ["info", "info"],
    ["success", "success"],
    ["warning-text", "warning"],
  ].flatMap(([icon, status]) => [
    [icon, `${status}/4@background`],
    [icon, `${status}/4@card`],
  ]),
];

/**
 * Known failures, each named and with its reason. A listed pair that fails is
 * reported as known instead of failing the gate; a listed pair that passes
 * fails the gate (the entry is stale and must go), and so does any unlisted
 * failing pair. `kind` is "decision" (kept on purpose) or "temporary" (to fix).
 */
export const KNOWN_EXCEPTIONS = [
  ...[
    ["light", "background"],
    ["light", "card"],
    ["dark", "background"],
    ["dark", "card"],
  ].map(([mode, bg]) => ({
    file: "src/base/theme/themes/middag.css",
    mode,
    fg: "input",
    bg,
    kind: "decision",
    reason:
      "MIDDAG keeps its pale --input form border: decision of the design system owner on 21/12/2026 (borders, option A), reconfirmed on 25/12/2026.",
  })),
];

const exceptionKey = (e) => [e.file, e.mode, e.fg, e.bg].join("|");

/**
 * Applies the known exceptions to a report ({ file: rows }). Returns the rows
 * that fail the gate, the known ones, and the stale exceptions.
 */
export function applyExceptions(report, exceptions = KNOWN_EXCEPTIONS) {
  const byKey = new Map(exceptions.map((e) => [exceptionKey(e), e]));
  const failing = [];
  const known = [];
  const seen = new Set();
  for (const [file, rows] of Object.entries(report)) {
    for (const row of rows) {
      const key = exceptionKey({ file, ...row });
      const exception = byKey.get(key);
      if (exception) seen.add(key);
      if (row.pass) continue;
      if (exception) known.push({ file, ...row, exception });
      else failing.push({ file, ...row });
    }
  }
  const stale = exceptions.filter((e) => {
    const key = exceptionKey(e);
    if (!(e.file in report)) return false;
    if (!seen.has(key)) return true;
    return !known.some((k) => exceptionKey(k) === key);
  });
  return { failing, known, stale };
}

// ── Color math ───────────────────────────────────────────────────────────────

/** oklch(L C H) → OKLab [L, a, b]. */
function oklchToOklab([l, c, h]) {
  const rad = (h * Math.PI) / 180;
  return [l, c * Math.cos(rad), c * Math.sin(rad)];
}

/** OKLab → linear sRGB (Björn Ottosson's reference matrices), clamped. */
function oklabToLinearSrgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Relative luminance (WCAG) of a linear sRGB triple. */
function luminance([r, g, b]) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(linA, linB) {
  const [hi, lo] = [luminance(linA), luminance(linB)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ── Token parsing ────────────────────────────────────────────────────────────

const OKLCH_RE = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/;
const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const VAR_RE = /^var\(\s*--([a-z0-9-]+)\s*\)$/;

/** sRGB hex → oklch [L, C, H], so every token is stored the same way. */
function hexToOklch(hex) {
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  const [r, g, b] = [0, 2, 4].map((i) => toLinear(parseInt(full.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, B);
  const H = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return [L, C, H];
}

/**
 * Parses the `--name: value` declarations of one CSS block body. A color is
 * stored as oklch [L, C, H] (`oklch()` and hex values); `var(--other)` is kept
 * as a reference and resolved once the whole mode is known. Other values
 * (`color-mix()`, keywords, fonts, sizes) are not colors the gate measures.
 */
function parseBlock(body) {
  const tokens = {};
  for (const match of body.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const value = match[2].trim();
    const okl = OKLCH_RE.exec(value);
    const hex = HEX_RE.exec(value);
    const ref = VAR_RE.exec(value);
    if (okl) tokens[match[1]] = okl.slice(1, 4).map(Number);
    else if (hex) tokens[match[1]] = hexToOklch(hex[1]);
    else if (ref) tokens[match[1]] = { ref: ref[1] };
  }
  return tokens;
}

/** Top-level rule blocks of a stylesheet: `{ selectors, body }`, in order. */
function topLevelBlocks(css) {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  let depth = 0;
  let start = 0;
  let open = -1;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") {
      if (depth === 0) open = i;
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        const prelude = source.slice(start, open).trim();
        if (!prelude.startsWith("@")) {
          blocks.push({
            // A comma inside :where(…) does not separate selectors.
            selectors: prelude.split(/,(?![^(]*\))/).map((sel) => sel.trim().replace(/\s+/g, " ")),
            body: source.slice(open + 1, i),
          });
        }
        start = i + 1;
      }
    } else if (ch === ";" && depth === 0) {
      start = i + 1;
    }
  }
  return blocks;
}

// What marks a selector as dark mode: the `.dark` class or `[data-theme="dark"]`
// on an ancestor (or on `:root` itself).
const DARK_MARK_RE = /(^|\s)(:root)?(\.dark|\[data-theme=(?:"dark"|'dark'|dark)\])(?=\s|$)/g;

/** The light selector (`:root` or `.theme-<name>`) a selector targets, or null. */
function lightTarget(sel) {
  return sel === ":root" || /^\.theme-[a-z0-9-]+$/.test(sel) ? sel : null;
}

/**
 * The light selector a dark-mode selector overrides, or null when it is not a
 * dark-mode token block: `.dark` and `[data-theme="dark"] .theme-x` target
 * `.theme-x`; `.dark`, `:root.dark` and `[data-theme="dark"]` alone target
 * `:root`. A selector that reaches further (`.dark .theme-x .bg-destructive`)
 * styles one element, not the theme, and is skipped. The app root that carries
 * data-theme itself, with the theme on it or above it, targets the theme too.
 */
const DARK_ROOT_RE =
  /^:where\(\.middag-root(\.theme-[a-z0-9-]+), \1 \.middag-root\)\[data-theme="dark"\]$/;

function darkTarget(sel) {
  const root = DARK_ROOT_RE.exec(sel);
  if (root) return root[1];
  if (!new RegExp(DARK_MARK_RE.source).test(sel)) return null;
  const rest = sel.replace(DARK_MARK_RE, " ").trim();
  if (rest === "" || rest === ":root") return ":root";
  return /^\.theme-[a-z0-9-]+$/.test(rest) ? rest : null;
}

/** Resolves `var(--x)` references inside one mode; unresolved ones are dropped. */
function resolveRefs(tokens) {
  const out = {};
  const lookup = (name, seen) => {
    const value = tokens[name];
    if (!value || seen.has(name)) return undefined;
    if (Array.isArray(value)) return value;
    return lookup(value.ref, new Set([...seen, name]));
  };
  for (const name of Object.keys(tokens)) {
    const value = lookup(name, new Set());
    if (value) out[name] = value;
  }
  return out;
}

/**
 * Light and dark token blocks of a stylesheet, read from the selectors
 * themselves: every top-level block whose selectors all target the same light
 * selector (`:root` or one `.theme-*` class) is a light block, and every block
 * whose selectors are that selector under a dark-mode mark is a dark block.
 * Several blocks of the same kind merge in source order, the way the cascade
 * applies them.
 */
export function tokenBlocks(css) {
  const light = {};
  const dark = {};
  let target = null;
  let lightCount = 0;
  let darkCount = 0;
  for (const { selectors, body } of topLevelBlocks(css)) {
    const lights = selectors.map(lightTarget);
    const darks = selectors.map(darkTarget);
    const kind = lights.every(Boolean) ? "light" : darks.every(Boolean) ? "dark" : null;
    if (!kind) continue;
    const targets = new Set(kind === "light" ? lights : darks);
    if (targets.size !== 1) continue;
    const [blockTarget] = targets;
    target ??= blockTarget;
    if (blockTarget !== target) continue;
    if (kind === "light") {
      Object.assign(light, parseBlock(body));
      lightCount += 1;
    } else {
      Object.assign(dark, parseBlock(body));
      darkCount += 1;
    }
  }
  return { target, light, dark, lightCount, darkCount };
}

/**
 * Light and dark token maps of a token file. Dark inherits every light token
 * it does not redeclare (the dark block only overrides). With `base`, the file
 * is an overlay (a `.theme-*` class) measured on top of the default tokens.
 */
export function parseThemes(css, base = null) {
  const blocks = tokenBlocks(css);
  if (!blocks.lightCount) throw new Error("No light (:root or .theme-*) token block found");
  // A theme class sets its light values on its own element, so in dark mode
  // they still win over the inherited dark :root values unless its dark block
  // redeclares them.
  const light = resolveRefs({ ...(base?.raw?.light ?? base?.light ?? {}), ...blocks.light });
  const rawDark = {
    ...(base?.raw?.dark ?? base?.dark ?? {}),
    ...blocks.light,
    ...blocks.dark,
  };
  const dark = resolveRefs(rawDark);
  return {
    light,
    dark,
    hasDark: blocks.darkCount > 0,
    raw: { light: { ...(base?.raw?.light ?? {}), ...blocks.light }, dark: rawDark },
  };
}

// ── Color expressions ────────────────────────────────────────────────────────

function tokenLab(tokens, name) {
  const value = tokens[name];
  if (!value) throw new Error(`Unknown token --${name}`);
  return oklchToOklab(value);
}

/** Resolves a color expression to linear sRGB. */
export function resolve(tokens, expr) {
  const mix = /^mix\(([a-z0-9-]+),([a-z0-9-]+),(\d+)\)$/.exec(expr);
  if (mix) {
    const a = tokenLab(tokens, mix[1]);
    const b = tokenLab(tokens, mix[2]);
    const t = Number(mix[3]) / 100;
    return oklabToLinearSrgb(a.map((v, i) => v * (1 - t) + b[i] * t));
  }
  const alpha = /^([a-z0-9-]+)\/(\d+)@([a-z0-9-]+)$/.exec(expr);
  if (alpha) {
    // Alpha compositing happens on gamma-encoded sRGB in the browser.
    const top = oklabToLinearSrgb(tokenLab(tokens, alpha[1])).map(toGamma);
    const base = oklabToLinearSrgb(tokenLab(tokens, alpha[3])).map(toGamma);
    const t = Number(alpha[2]) / 100;
    return top.map((v, i) => toLinear(v * t + base[i] * (1 - t)));
  }
  return oklabToLinearSrgb(tokenLab(tokens, expr));
}

/** Measures every pair in both modes. */
export function measure(css, { base = null, textPairs = TEXT_PAIRS, uiPairs = UI_PAIRS } = {}) {
  const themes = parseThemes(css, base);
  const rows = [];
  for (const mode of ["light", "dark"]) {
    const tokens = themes[mode];
    for (const [pairs, min, kind] of [
      [textPairs, TEXT_MIN, "text"],
      [uiPairs, UI_MIN, "ui"],
    ]) {
      for (const [fg, bg, modes] of pairs) {
        if (modes && !modes.includes(mode)) continue;
        const ratio = contrastRatio(resolve(tokens, fg), resolve(tokens, bg));
        // Truncate (never round up) so a displayed 4.50 always means >= 4.5.
        const shown = Math.floor(ratio * 100) / 100;
        rows.push({ mode, kind, fg, bg, ratio: shown, min, pass: ratio >= min });
      }
    }
  }
  return rows;
}

// ── CLI ──────────────────────────────────────────────────────────────────────

function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const asJson = argv.includes("--json");
  const files = argv.filter((a) => !a.startsWith("--"));
  const targets = files.length ? files : defaultTargets(root);

  // A named theme (themes/*.css) only overrides some tokens: it is measured on
  // top of the default tokens, the way it renders.
  const read = (file) => readFileSync(path.resolve(root, file), "utf8");
  const defaults = parseThemes(read(DEFAULT_TOKENS));

  const report = {};
  for (const file of targets) {
    const isOverlay = path.resolve(root, file) !== path.resolve(root, DEFAULT_TOKENS);
    const css = read(file);
    // A file without a dark block would measure the light values twice and
    // pass silently, which is how the dark mode went unmeasured before.
    if (!parseThemes(css, isOverlay ? defaults : null).hasDark) {
      throw new Error(`${file}: no dark-mode token block found (.dark or [data-theme="dark"])`);
    }
    report[file] = measure(css, { base: isOverlay ? defaults : null });
  }
  const { failing, known, stale } = applyExceptions(report);
  const failed = failing.length + stale.length;

  if (asJson) {
    console.log(JSON.stringify({ failed, failing, known, stale, report }, null, 2));
    return failed ? 1 : 0;
  }
  const knownKeys = new Set(known.map((k) => [k.file, k.mode, k.fg, k.bg].join("|")));
  for (const [file, rows] of Object.entries(report)) {
    console.log(`\n${file}`);
    for (const r of rows) {
      const isKnown = knownKeys.has([file, r.mode, r.fg, r.bg].join("|"));
      const mark = r.pass ? "ok  " : isKnown ? "KNOWN" : "FAIL";
      console.log(
        `  ${mark.padEnd(5)} ${r.mode.padEnd(5)} ${r.ratio.toFixed(2).padStart(5)}:1 (min ${r.min}) ${r.fg} on ${r.bg}`,
      );
    }
  }
  if (known.length) {
    console.log(`\n${known.length} known exception(s):`);
    for (const k of known)
      console.log(
        `  ${k.file} ${k.mode} ${k.fg} on ${k.bg} [${k.exception.kind}]: ${k.exception.reason}`,
      );
  }
  for (const e of stale) {
    console.log(
      `\nSTALE exception (the pair passes now; remove it): ${e.file} ${e.mode} ${e.fg} on ${e.bg}`,
    );
  }
  if (failing.length) console.log(`\n${failing.length} pair(s) below the minimum.`);
  if (!failed) console.log("\nAll pairs pass (known exceptions listed above).");
  return failed ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}
