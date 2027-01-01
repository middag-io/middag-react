/**
 * A theme for the tests only: every variation is different from `classic`, so
 * a component that reads the theme changes with it.
 */
import type { ThemeDefinition } from "@/base/theme/theme-context";

export const OPPOSITE: Required<ThemeDefinition> = {
  id: "opposite",
  className: "theme-opposite",
  badge: { variant: "outline", rounded: false },
  button: { size: "sm" },
  tabs: { variant: "pill" },
  table: { density: "compact", stripedRows: true },
  card: { bordered: false },
  sidebar: { width: "200px", icon: "40px" },
};
