/**
 * Spot — a small illustration of one concept (empty, error, achievement, no
 * results, no access), for empty states, errors and milestones.
 *
 * Always next to a text that explains the situation, so it is decorative for
 * screen readers. The "color" tone uses the theme's chart colors (the brand
 * colors in the MIDDAG theme); "neutral" is for everyday tasks.
 */

import type { CSSProperties, ReactElement } from "react";

import { cn } from "@/lib/utils";

export type SpotName = "empty" | "error" | "success" | "no-results" | "no-access";
export type SpotTone = "color" | "neutral";

export interface SpotProps {
  name: SpotName;
  tone?: SpotTone;
  /** Side in px. Default 112. */
  size?: number;
  className?: string;
}

/** Colors of each tone, from tokens every theme defines. */
const TONES: Record<SpotTone, CSSProperties> = {
  color: {
    "--spot-1": "var(--chart-2)",
    "--spot-2": "var(--chart-1)",
    "--spot-3": "var(--chart-3)",
    "--spot-4": "var(--chart-5)",
    "--spot-5": "var(--chart-4)",
    "--spot-bg": "color-mix(in oklab, var(--chart-2) 16%, var(--card))",
    "--spot-line": "color-mix(in oklab, var(--chart-2) 35%, var(--card))",
    // Highlights drawn on top of the colored shapes: white in both modes.
    "--spot-detail": "white",
  } as CSSProperties,
  neutral: {
    "--spot-1": "color-mix(in oklab, var(--muted-foreground) 85%, var(--background))",
    "--spot-2": "color-mix(in oklab, var(--muted-foreground) 55%, var(--background))",
    "--spot-3": "color-mix(in oklab, var(--muted-foreground) 85%, var(--background))",
    "--spot-4": "color-mix(in oklab, var(--muted-foreground) 70%, var(--background))",
    "--spot-5": "color-mix(in oklab, var(--muted-foreground) 40%, var(--background))",
    "--spot-bg": "var(--muted)",
    "--spot-line": "color-mix(in oklab, var(--muted-foreground) 35%, var(--background))",
    "--spot-detail": "white",
  } as CSSProperties,
};

const ART: Record<SpotName, ReactElement> = {
  // Empty: dashed folder with a "+"
  empty: (
    <>
      <rect
        x="30"
        y="40"
        width="60"
        height="44"
        rx="6"
        fill="none"
        stroke="var(--spot-line)"
        strokeWidth="3"
        strokeDasharray="7 6"
      />
      <path d="M30 52h60" stroke="var(--spot-line)" strokeWidth="3" strokeDasharray="7 6" />
      <rect x="38" y="30" width="26" height="12" rx="4" fill="var(--spot-2)" />
      <circle cx="86" cy="82" r="14" fill="var(--spot-1)" />
      <path
        d="M86 75v14M79 82h14"
        stroke="var(--spot-detail)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </>
  ),
  // Error: unplugged connector
  error: (
    <>
      <path d="M18 66h22" stroke="var(--spot-line)" strokeWidth="4" strokeLinecap="round" />
      <rect x="38" y="54" width="18" height="24" rx="5" fill="var(--spot-1)" />
      <path d="M56 60h8M56 72h8" stroke="var(--spot-1)" strokeWidth="4" strokeLinecap="round" />
      <rect x="70" y="52" width="18" height="28" rx="5" fill="var(--spot-2)" />
      <path d="M88 66h14" stroke="var(--spot-line)" strokeWidth="4" strokeLinecap="round" />
      <path
        d="M60 36l4 8M70 34l-1 9M78 40l-6 6"
        stroke="var(--spot-4)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  // Achievement: medal with a check and confetti
  success: (
    <>
      <path d="M48 70l-8 26 12-6 6 12 6-26z" fill="var(--spot-2)" />
      <path d="M72 70l8 26-12-6-6 12-6-26z" fill="var(--spot-1)" />
      <circle cx="60" cy="54" r="22" fill="var(--spot-5)" />
      <circle
        cx="60"
        cy="54"
        r="15"
        fill="none"
        stroke="var(--spot-detail)"
        strokeWidth="3"
        opacity=".7"
      />
      <path
        d="M52 54l6 6 11-12"
        stroke="var(--spot-detail)"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="38" r="4" fill="var(--spot-4)" />
      <circle cx="94" cy="32" r="3.5" fill="var(--spot-3)" />
      <rect
        x="92"
        y="62"
        width="7"
        height="7"
        rx="1.5"
        transform="rotate(20 95 65)"
        fill="var(--spot-1)"
      />
      <rect
        x="20"
        y="70"
        width="7"
        height="7"
        rx="1.5"
        transform="rotate(-15 23 73)"
        fill="var(--spot-3)"
      />
    </>
  ),
  // No results: magnifier over empty list lines
  "no-results": (
    <>
      <rect x="22" y="36" width="50" height="8" rx="4" fill="var(--spot-line)" />
      <rect x="22" y="52" width="38" height="8" rx="4" fill="var(--spot-line)" />
      <rect x="22" y="68" width="44" height="8" rx="4" fill="var(--spot-line)" />
      <circle
        cx="74"
        cy="62"
        r="17"
        fill="var(--background)"
        stroke="var(--spot-1)"
        strokeWidth="6"
      />
      <path d="M86 75l12 12" stroke="var(--spot-1)" strokeWidth="7" strokeLinecap="round" />
      <path
        d="M68 56l12 12M80 56L68 68"
        stroke="var(--spot-4)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </>
  ),
  // No access: padlock
  "no-access": (
    <>
      <path
        d="M46 56V46a14 14 0 0 1 28 0v10"
        fill="none"
        stroke="var(--spot-1)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <rect x="38" y="54" width="44" height="34" rx="7" fill="var(--spot-2)" />
      <circle cx="60" cy="68" r="5" fill="var(--spot-detail)" />
      <path d="M60 72v7" stroke="var(--spot-detail)" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
};

export function Spot({ name, tone = "color", size = 112, className }: SpotProps): ReactElement {
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      aria-hidden
      data-slot="spot"
      data-spot={name}
      className={cn("shrink-0", className)}
      style={TONES[tone]}
    >
      <circle cx="60" cy="60" r="52" fill="var(--spot-bg)" />
      {ART[name]}
    </svg>
  );
}
