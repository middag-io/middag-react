"use client";

import { createContext, useContext } from "react";

import type { Emphasis, Tone } from "@/contracts/generated";

// ── Types ────────────────────────────────────────────────────────────────────

export interface InspectorAction {
  id: string;
  label: string;
  icon?: string;
  href?: string;
}

export interface InspectorSection {
  id: string;
  title: string;
  fields: InspectorField[];
  actions?: InspectorAction[];
}

export interface InspectorField {
  key: string;
  label: string;
  value: string | number | boolean | null;
  kind?: "text" | "status" | "boolean" | "timestamp" | "link" | "badge" | "code";
}

export interface InspectorHeaderAction {
  id: string;
  label: string;
  icon?: string;
  variant?: "primary" | "ghost";
}

export interface InspectorResponse {
  title: string;
  /** Subtitle shown above title (e.g. "CON-104 · Conector"). */
  subtitle?: string;
  /** Status badge shown in status row below header. */
  badge?: string;
  /**
   * Semantic colour of the status badge (`Tone`: neutral | info | success |
   * warning | danger). Missing or unknown values render as `neutral`.
   */
  tone?: Tone;
  /**
   * Weight of the status badge (`Emphasis`: subtle | strong). `subtle` (the
   * default) is the tinted pill, `strong` the solid pill. Unknown values render
   * as `subtle`.
   */
  badgeEmphasis?: Emphasis;
  /** Header-level actions (e.g. sync button). */
  headerActions?: InspectorHeaderAction[];
  /** Activity item count (shown on activity tab). */
  activityCount?: number;
  sections: InspectorSection[];
}

export interface InspectorContextValue {
  selectedId: string | number | null;
  select: (id: string | number) => void;
  close: () => void;
  enabled: boolean;
  data: InspectorResponse | null;
  loading: boolean;
  width: number;
}

// ── Context ──────────────────────────────────────────────────────────────────
//
// The Community engine owns the inspector CONTEXT (so Community blocks — DenseTable,
// CardGrid — can call useInspector() and degrade gracefully), but NOT the
// provider. The Pro @middag-io/react-pro InspectorProvider fills this context
// with real data fetching; without it, the no-op default keeps the inspector
// disabled. The Pro InspectorData config type lives in @middag-io/react-pro.

export const InspectorContext = createContext<InspectorContextValue>({
  selectedId: null,
  select: () => {},
  close: () => {},
  enabled: false,
  data: null,
  loading: false,
  width: 380,
});

export function useInspector(): InspectorContextValue {
  return useContext(InspectorContext);
}
