/**
 * Hand-written declarations for build-pages-site.mjs (plain-JS CLI), so the
 * vitest suite (tests/scripts/) can import it with real types.
 */
/** Markdown pages of docs/, as site paths without extension (index excluded). */
export function formerPagePaths(docsDir: string): string[];
export function redirectsFile(pages: readonly string[]): string;
export const HEADERS: string;
export const INDEX_HTML: string;
/** Assemble the ui-docs.middag.io site into outDir and return it. */
export function buildPagesSite(outDir: string, root?: string): string;
