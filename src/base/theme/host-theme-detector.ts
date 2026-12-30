/**
 * Host theme detector — detects dark/light mode from the host page. What only one host uses comes from
 * its connector (`describeHostPage`)
 *
 * Designed to be defensive: each host CMS/theme may implement dark mode differently.
 * Detection is read-only — never modifies the host's DOM, classes, or localStorage.
 *
 * Priority order:
 *   1. Class/attribute on <html> and <body>
 *   2. Known localStorage keys (scan, not assume)
 *   3. prefers-color-scheme media query (OS fallback)
 *
 * CSS isolation via .middag-root
 */

import { hostPage } from "@/base/theme/host-page";

export type DetectedTheme = "dark" | "light" | "auto";

// ── Class/attribute patterns ────────────────────────────────────────────────

/** CSS classes that indicate dark mode on <html> or <body> */
const DARK_CLASS_PATTERNS = [
  "dark",
  "theme-dark",
  "dark-mode",
  "darkmode",
  "is-dark",
  "night",
] as const;

/** data-* attributes checked on <html> and <body> */
const DARK_ATTRIBUTE_CHECKS: { attr: string; value: string }[] = [
  { attr: "data-theme", value: "dark" },
  { attr: "data-bs-theme", value: "dark" }, // Bootstrap 5.3+
  { attr: "data-color-scheme", value: "dark" },
  { attr: "data-color-mode", value: "dark" }, // GitHub-style
];

/** Scan element for dark mode indicators */
function elementHasDarkIndicator(el: Element): boolean {
  const classes = el.classList;
  const host = hostPage().dark;
  for (const pattern of [...DARK_CLASS_PATTERNS, ...(host?.classes ?? [])]) {
    if (classes.contains(pattern)) return true;
  }

  for (const { attr, value } of DARK_ATTRIBUTE_CHECKS) {
    if (el.getAttribute(attr) === value) return true;
  }
  for (const [attr, value] of Object.entries(host?.attributes ?? {})) {
    if (el.getAttribute(attr) === value) return true;
  }

  const style = (el as HTMLElement).style;
  if (style.colorScheme === "dark") return true;

  return false;
}

// ── localStorage patterns ───────────────────────────────────────────────────

/**
 * localStorage keys that many pages use for dark mode.
 * Scanned defensively — no single key is assumed to exist.
 */
const STORAGE_DARK_INDICATORS: Readonly<Record<string, readonly string[]>> = {
  "theme-dark-mode": ["true", "1", "dark"],
  darkmode: ["true", "1", "dark", "enabled"],
  "dark-mode": ["true", "1", "dark"],
  theme: ["dark"],
  "color-scheme": ["dark"],
  "color-mode": ["dark"],
};

function localStorageIndicatesDark(): boolean | null {
  try {
    for (const [key, darkValues] of [
      ...Object.entries(STORAGE_DARK_INDICATORS),
      ...Object.entries(hostPage().dark?.storage ?? {}),
    ]) {
      const stored = localStorage.getItem(key);
      if (stored !== null && darkValues.includes(stored.toLowerCase())) {
        return true;
      }
    }
  } catch {
    // localStorage not available
  }
  return null;
}

// ── OS media query ──────────────────────────────────────────────────────────

function osPrefersColorScheme(): DetectedTheme {
  if (typeof window === "undefined") return "auto";
  if (window.matchMedia("(prefers-color-scheme: dark)").matches) return "dark";
  if (window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  return "auto";
}

// ── Main detector ───────────────────────────────────────────────────────────

/**
 * Detect the host page's theme. Read-only — never modifies host DOM.
 *
 * Returns 'dark', 'light', or 'auto' (couldn't determine).
 */
export function detectHostTheme(): DetectedTheme {
  if (typeof document === "undefined") return "auto";

  // 1. Check <html> and <body> for class/attribute indicators
  if (elementHasDarkIndicator(document.documentElement) || elementHasDarkIndicator(document.body)) {
    return "dark";
  }

  // Check for explicit light indicators
  if (
    document.documentElement.getAttribute("data-theme") === "light" ||
    document.documentElement.getAttribute("data-bs-theme") === "light" ||
    document.body.getAttribute("data-theme") === "light"
  ) {
    return "light";
  }

  // 2. Check localStorage patterns
  const lsResult = localStorageIndicatesDark();
  if (lsResult === true) return "dark";

  // 3. Fall back to OS preference
  return osPrefersColorScheme();
}

// ── Attributes to observe for MutationObserver ──────────────────────────────

export const observedAttributes = (): string[] => [
  "class",
  "style",
  ...DARK_ATTRIBUTE_CHECKS.map(({ attr }) => attr),
  ...Object.keys(hostPage().dark?.attributes ?? {}),
];
