export type EffectiveTheme = "light" | "dark";

/**
 * The theme currently applied to the document, as applyTheme
 * (base/theme/appearance) left it.
 *
 * Single source of the rule, so code that creates a .middag-root after boot
 * (the portal container) can carry the same value without re-deriving it from
 * preference or media query.
 */
export function getAppliedTheme(): EffectiveTheme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}
