/**
 * The patterns that come from the server: ECMAScript under the `v` flag, as the
 * server reads them and as a browser reads the `pattern` of an input. With it a
 * character is one code point, and `\p{L}` is a letter of any alphabet.
 *
 * It refuses some of what a pattern with no flag takes: an escape that is not
 * needed (`a\-b`), and inside a class a sign such as `(` or a hyphen at the edge
 * with no escape (`[(]`, `[a-]`).
 */

/** The pattern as a `RegExp`, or null when this browser does not read it. */
export function readPattern(source: string, flag: "v" | "u" = "v"): RegExp | null {
  try {
    return new RegExp(source, flag);
  } catch {
    return null;
  }
}

/**
 * The same, also in a browser from before that flag: Chrome 112, Firefox 116 and
 * Safari 17. The `u` flag reads the other patterns alike, except two kinds.
 */
export function readPatternInAnyBrowser(source: string): RegExp | null {
  const read = readPattern(source);
  if (read || readPattern("")) return read;
  // An operation between sets, `&&` or `--` inside a class, is text there. It is not read.
  if (/\[[^\]]*(?:&&|--)/.test(source.replace(/\\[^]/g, "x"))) return null;
  // And these have no escape there, inside a class.
  const plain = source.replace(/\\([^])/g, (all, one: string) =>
    "&!#%,:;<=>@`~".includes(one) ? one : all,
  );
  return readPattern(plain, "u");
}

/** How many characters a text has, as the server counts them: an emoji of one code is one. */
export function countCharacters(text: string): number {
  return [...text].length;
}
