/**
 * Size — the width a producer asks for a modal dialog or a side panel. It is an
 * open vocabulary on the wire: a size this renderer does not know falls back to
 * the surface's default width. What each size means in pixels or classes is
 * decided here, once.
 */

import type { Size } from "@/contracts/generated";

import { knownValue } from "./php-wire";

/** The sizes this renderer draws. */
export const KNOWN_SIZES = ["xs", "sm", "md", "lg", "xl", "full"] as const;

export type KnownSize = (typeof KNOWN_SIZES)[number];

/** The size when this renderer knows it, otherwise `undefined` (use the default). */
export function resolveSize(size: Size | null | undefined): KnownSize | undefined {
  return knownValue(size, KNOWN_SIZES);
}

/**
 * Max-width class of a dialog for each size. sm…xl read the named dialog widths
 * (400, 600, 800 and 968px, `--dialog-width-*` in design-tokens.css).
 */
const DIALOG_SIZE_CLASS: Record<KnownSize, string> = {
  xs: "sm:max-w-sm",
  sm: "sm:max-w-(--dialog-width-sm)",
  md: "sm:max-w-(--dialog-width-md)",
  lg: "sm:max-w-(--dialog-width-lg)",
  xl: "sm:max-w-(--dialog-width-xl)",
  full: "sm:max-w-[min(72rem,calc(100vw-4rem))]",
};

/** Default dialog size. */
export const DEFAULT_DIALOG_SIZE: KnownSize = "md";

/** Max-width class of a dialog; an unknown or missing size gets the default. */
export function dialogSizeClass(size: Size | null | undefined): string {
  return DIALOG_SIZE_CLASS[resolveSize(size) ?? DEFAULT_DIALOG_SIZE];
}

/** Width of a side drawer for each size: pixels, or a CSS length for `full`. */
const DRAWER_WIDTH: Record<KnownSize, number | string> = {
  xs: 320,
  sm: 384,
  md: 480,
  lg: 640,
  xl: 800,
  full: "100vw",
};

/**
 * Width of a side drawer. A known size wins; an unknown or missing size falls
 * back to `fallback` (the drawer's configured pixel width).
 */
export function drawerWidth(size: Size | null | undefined, fallback: number): number | string {
  const known = resolveSize(size);
  return known ? DRAWER_WIDTH[known] : fallback;
}
