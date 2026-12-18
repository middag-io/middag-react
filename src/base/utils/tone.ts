/**
 * Tone — the semantic colour of a state (status, progress, timeline entry,
 * navigation dot, status strip). It is an open vocabulary on the wire: a newer
 * producer may send a tone this renderer does not know. An unknown or missing
 * tone degrades to `neutral`, never to an alarming colour.
 *
 * Every reader of a Tone styles it through this module, so one tone looks the
 * same in a table pill, a progress bar and a status strip.
 */

import {
  Alert02Icon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  MinusSignCircleIcon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

import type { Emphasis, Tone } from "@/contracts/generated";

import { knownValue } from "./php-wire";

/** The tones this renderer draws. */
export const KNOWN_TONES = ["neutral", "info", "success", "warning", "danger"] as const;

export type KnownTone = (typeof KNOWN_TONES)[number];

/** Tailwind classes for each surface a tone colours. */
export interface ToneStyle {
  /** Foreground text colour. */
  text: string;
  /** Subtle pill: tinted background with a readable darker text. */
  pill: string;
  /** Solid fill: status dots, progress bars, timeline markers. */
  solid: string;
  /** Readable text on the solid fill (dark on warning, light elsewhere). */
  onSolid: string;
  /** Container accent: left border with a faint tinted background. */
  accent: string;
}

const TONE_STYLES: Record<KnownTone, ToneStyle> = {
  neutral: {
    text: "text-muted-foreground",
    pill: "bg-muted text-muted-foreground",
    solid: "bg-muted-foreground",
    onSolid: "text-background",
    accent: "border-l-4 border-l-muted-foreground bg-muted/40",
  },
  info: {
    text: "text-info-text",
    pill: "bg-info-subtle text-info-text",
    solid: "bg-info",
    onSolid: "text-info-foreground",
    accent: "border-l-4 border-l-info bg-info-subtle/20",
  },
  success: {
    text: "text-success-text",
    pill: "bg-success-subtle text-success-text",
    solid: "bg-success",
    onSolid: "text-success-foreground",
    accent: "border-l-4 border-l-success bg-success-subtle/20",
  },
  warning: {
    text: "text-warning-text",
    pill: "bg-warning-subtle text-warning-text",
    solid: "bg-warning",
    onSolid: "text-warning-foreground",
    accent: "border-l-4 border-l-warning bg-warning-subtle/20",
  },
  danger: {
    text: "text-destructive-text",
    pill: "bg-destructive-subtle text-destructive-text",
    solid: "bg-destructive",
    onSolid: "text-destructive-foreground",
    accent: "border-l-4 border-l-destructive bg-destructive-subtle/20",
  },
};

/** The tone when this renderer knows it, otherwise `neutral`. */
export function resolveTone(tone: Tone | null | undefined): KnownTone {
  return knownValue(tone, KNOWN_TONES) ?? "neutral";
}

/** The styling of a tone; an unknown or missing tone gets the neutral styling. */
export function toneStyle(tone: Tone | null | undefined): ToneStyle {
  return TONE_STYLES[resolveTone(tone)];
}

const TONE_ICONS: Record<KnownTone, IconSvgElement> = {
  neutral: MinusSignCircleIcon as unknown as IconSvgElement,
  info: InformationCircleIcon as unknown as IconSvgElement,
  success: CheckmarkCircle02Icon as unknown as IconSvgElement,
  warning: Alert02Icon as unknown as IconSvgElement,
  danger: CancelCircleIcon as unknown as IconSvgElement,
};

/**
 * The icon of a tone, for a state drawn with no text beside it (a status
 * indicator, a navigation dot): its shape says the state where the colour
 * alone would not (middag-react#206). An unknown tone gets the neutral icon.
 */
export function toneIcon(tone: Tone | null | undefined): IconSvgElement {
  return TONE_ICONS[resolveTone(tone)];
}

/** The emphasis levels this renderer draws. */
export const KNOWN_EMPHASES = ["subtle", "strong"] as const;

export type KnownEmphasis = (typeof KNOWN_EMPHASES)[number];

/** The emphasis when this renderer knows it, otherwise `subtle`. */
export function resolveEmphasis(emphasis: Emphasis | null | undefined): KnownEmphasis {
  return knownValue(emphasis, KNOWN_EMPHASES) ?? "subtle";
}

/**
 * Classes of a badge coloured by a tone: `subtle` is the tinted pill, `strong`
 * the solid fill with the tone's readable foreground (dark text on warning).
 * An unknown emphasis is drawn as `subtle`.
 */
export function toneBadgeClass(
  tone: Tone | null | undefined,
  emphasis: Emphasis | null | undefined,
): string {
  const style = toneStyle(tone);
  return resolveEmphasis(emphasis) === "strong" ? `${style.solid} ${style.onSolid}` : style.pill;
}
