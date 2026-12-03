/**
 * A link target read as a browser's URL parser reads it: tab, CR and LF are
 * dropped anywhere, and C0 control characters and spaces at either end.
 * Allowlist checks run on this form, so "/\t/host" cannot pass as a relative
 * URL and then open as "//host".
 *
 * Written as a loop rather than a regular expression so the cost stays linear
 * on any input.
 */
export function browserUrlTarget(href: string): string {
  const withoutBreaks = href.replace(/[\t\n\r]/g, "");
  let start = 0;
  let end = withoutBreaks.length;
  while (start < end && withoutBreaks.charCodeAt(start) <= 0x20) start++;
  while (end > start && withoutBreaks.charCodeAt(end - 1) <= 0x20) end--;
  return withoutBreaks.slice(start, end);
}
