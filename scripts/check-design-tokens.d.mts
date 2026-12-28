/**
 * Hand-written declarations for check-design-tokens.mjs (plain-JS CLI), so the
 * vitest suite (tests/scripts/) can import the scanner with real types.
 */
export interface Finding {
  file: string;
  line: number;
  rule: "color" | "space" | "type" | "radius" | "layer" | "motion" | "shadow";
  match: string;
  why: string;
}

export function scanSource(source: string, file?: string): Finding[];

/** Same rules over the declaration values of a CSS source. */
export function scanCss(source: string, file?: string): Finding[];

/** The entry of the compiled styles (src/tailwind.css): colors only. */
export function scanEntryCss(source: string, file?: string): Finding[];
