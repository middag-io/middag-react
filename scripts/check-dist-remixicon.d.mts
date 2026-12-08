/**
 * Hand-written declarations for check-dist-remixicon.mjs (plain-JS CLI), so
 * the vitest suite (tests/scripts/) can import the pure helpers with real
 * types instead of a ts-ignore.
 */
export interface RemixiconSignature {
  re: RegExp;
  label: string;
}

export interface RemixiconFinding {
  path: string;
  label: string;
}

export const SIGNATURES: RemixiconSignature[];
export function listDistFiles(dir: string, base?: string): string[];
export function findRemixicon(dist: string): RemixiconFinding[];
export function checkDistRemixicon(dist: string): void;
