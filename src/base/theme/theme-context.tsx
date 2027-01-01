/**
 * The theme of a part of the screen, for the components inside it.
 *
 * With no MIDDAGThemeProvider around, useThemeOverrides() gives `classic`, the
 * screen with no theme, so it is safe to call anywhere.
 */

import {
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react";

import {
  getThemeOverrides,
  getThemes,
  onThemesChange,
  ThemeContext,
  type ThemeName,
  type ThemeOverrides,
} from "@/base/theme/theme-registry";

export {
  getThemeOverrides,
  getThemes,
  registerTheme,
  THEME_IDS,
  type BadgeOverrides,
  type ButtonOverrides,
  type CardOverrides,
  type SidebarOverrides,
  type TableOverrides,
  type TabsOverrides,
  type ThemeDefinition,
  type ThemeId,
  type ThemeName,
  type ThemeOverrides,
} from "@/base/theme/theme-registry";

/** The variations of the theme around. */
// eslint-disable-next-line react-refresh/only-export-components
export function useThemeOverrides(): ThemeOverrides {
  return useContext(ThemeContext);
}

/** The themes that can be chosen, kept up to date: for a menu of themes. */
// eslint-disable-next-line react-refresh/only-export-components
export function useThemes(): readonly ThemeOverrides[] {
  return useSyncExternalStore(onThemesChange, getThemes, getThemes);
}

export interface MIDDAGThemeProviderProps {
  /** A theme of this package, or a registered one. Any other name gives `classic`. */
  theme: ThemeName;
  children: ReactNode;
}

export function MIDDAGThemeProvider({ theme, children }: MIDDAGThemeProviderProps): ReactElement {
  const read = (): ThemeOverrides => getThemeOverrides(theme);
  const overrides = useSyncExternalStore(onThemesChange, read, read);

  // After the screen is drawn: the theme may be registered right after it.
  useEffect(() => {
    if (import.meta.env?.DEV && overrides.id !== theme) {
      console.warn(
        `[@middag-io/react] Theme "${theme}" is not registered, so the components look like "classic". ` +
          `Call registerTheme({ id: "${theme}" }). Registered: ${getThemes()
            .map(({ id }) => id)
            .join(", ")}.`,
      );
    }
  }, [overrides, theme]);

  return <ThemeContext value={overrides}>{children}</ThemeContext>;
}
