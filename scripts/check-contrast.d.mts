/**
 * Hand-written declarations for check-contrast.mjs (plain-JS CLI), so the
 * vitest suite (tests/scripts/) can import the helpers with real types.
 */
export type Mode = "light" | "dark";
export type Pair = [fg: string, bg: string, modes?: Mode[]];
export type Oklch = [l: number, c: number, h: number];
export type Linear = [r: number, g: number, b: number];

export type RawValue = Oklch | { ref: string };

export interface Themes {
  light: Record<string, Oklch>;
  dark: Record<string, Oklch>;
  /** Whether the stylesheet has a dark-mode token block. */
  hasDark?: boolean;
  /** Unresolved values (with `var()` references), used as the base of an overlay. */
  raw?: { light: Record<string, RawValue>; dark: Record<string, RawValue> };
}

export interface TokenBlocks {
  target: string | null;
  light: Record<string, RawValue>;
  dark: Record<string, RawValue>;
  lightCount: number;
  darkCount: number;
}

export interface KnownException {
  file: string;
  mode: Mode;
  fg: string;
  bg: string;
  kind: "decision" | "temporary";
  reason: string;
}

export interface ReportRow extends PairResult {
  file: string;
}

export interface PairResult {
  mode: Mode;
  kind: "text" | "ui";
  fg: string;
  bg: string;
  ratio: number;
  min: number;
  pass: boolean;
}

export const DEFAULT_TOKENS: string;
export const THEMES_DIR: string;
export const KNOWN_EXCEPTIONS: KnownException[];
export function defaultTargets(root: string): string[];
export function tokenBlocks(css: string): TokenBlocks;
export const TEXT_MIN: number;
export const UI_MIN: number;
export const TEXT_PAIRS: Pair[];
export const UI_PAIRS: Pair[];
export function contrastRatio(a: Linear, b: Linear): number;
export function parseThemes(css: string, base?: Themes | null): Themes;
export function resolve(tokens: Record<string, Oklch>, expr: string): Linear;
export function measure(
  css: string,
  options?: { base?: Themes | null; textPairs?: Pair[]; uiPairs?: Pair[] },
): PairResult[];
export function applyExceptions(
  report: Record<string, PairResult[]>,
  exceptions?: KnownException[],
): {
  failing: ReportRow[];
  known: (ReportRow & { exception: KnownException })[];
  stale: KnownException[];
};
