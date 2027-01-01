/**
 * Theme registry: the themes that a page can choose.
 *
 * This package registers the two whose CSS it ships, `classic` and `middag`.
 * Whoever has the CSS of another theme registers it with `registerTheme`, so
 * the package never names a theme that it does not have.
 *
 * CSS custom properties carry the colors, the radius and the shadows. What a
 * component has to choose (the variant of a badge, the density of a table) is
 * in the variations of the theme.
 */

import { createContext, type Context } from "react";

/** The themes of this package. A registered theme has any other name. */
export type ThemeId = "classic" | "middag";

/** The name of a theme: one of this package, or a registered one. */
export type ThemeName = ThemeId | (string & {});

export interface BadgeOverrides {
  variant: "default" | "outline" | "soft";
  rounded: boolean;
}

export interface ButtonOverrides {
  /** One size for the text buttons of the library. `auto`: each place has its own. */
  size: "auto" | "default" | "sm";
}

export interface TabsOverrides {
  /** One variant for the tabs of the library. `auto`: each place has its own. */
  variant: "auto" | "default" | "line" | "pill";
}

export interface TableOverrides {
  density: "compact" | "comfortable" | "spacious";
  stripedRows: boolean;
}

export interface CardOverrides {
  bordered: boolean;
}

/** The widths of the sidebar, open and as icons: any CSS length. */
export interface SidebarOverrides {
  width: string;
  icon: string;
}

/** A theme with every variation filled in. */
export interface ThemeOverrides {
  id: string;
  /** The class that carries the CSS of the theme, for `<body>` or the app root. */
  className: string;
  badge: BadgeOverrides;
  button: ButtonOverrides;
  tabs: TabsOverrides;
  table: TableOverrides;
  card: CardOverrides;
  sidebar: SidebarOverrides;
}

/** What `registerTheme` takes. A variation left out is the one of `classic`. */
export interface ThemeDefinition {
  /** Lowercase letters, digits and `-`, starting with a letter. */
  id: string;
  /** `theme-<id>` when left out. */
  className?: string;
  badge?: Partial<BadgeOverrides>;
  button?: Partial<ButtonOverrides>;
  tabs?: Partial<TabsOverrides>;
  table?: Partial<TableOverrides>;
  card?: Partial<CardOverrides>;
  sidebar?: Partial<SidebarOverrides>;
}

/** The screen with no theme: what each component draws when nobody chooses. */
const CLASSIC: ThemeOverrides = {
  id: "classic",
  className: "theme-classic",
  badge: { variant: "default", rounded: true },
  button: { size: "auto" },
  tabs: { variant: "auto" },
  table: { density: "comfortable", stripedRows: false },
  card: { bordered: true },
  sidebar: { width: "16rem", icon: "3rem" },
};

/** The brand theme changes the colors, the fonts and the radius, all in its CSS. */
const MIDDAG: ThemeOverrides = { ...CLASSIC, id: "middag", className: "theme-middag" };

/** A theme that is handed out cannot be written on: it is the one that every screen reads. */
function frozen(theme: ThemeOverrides): ThemeOverrides {
  Object.values(theme).forEach(Object.freeze);
  return Object.freeze(theme);
}
frozen(CLASSIC);
frozen(MIDDAG);

/** The variations of `classic`, with the ones that are given. `undefined` is not given. */
function filled<T extends object>(classic: T, given: Partial<T> = {}): T {
  const set = Object.entries(given).filter(([, value]) => value !== undefined);
  return { ...classic, ...Object.fromEntries(set) };
}

export const THEME_IDS: readonly ThemeId[] = ["classic", "middag"];

interface ThemeStore {
  themes: Map<string, ThemeOverrides>;
  listeners: Set<() => void>;
  /** The list handed out, replaced on each change so that React sees it. */
  list: readonly ThemeOverrides[];
  context: Context<ThemeOverrides>;
}

/**
 * One store for each copy of React. The package publishes this module twice, in
 * the main entry and under `theme/*` and `reui/*`, and an app that imports from
 * the two would have two registries and two contexts: a provider of one would
 * not reach a component of the other. Two plugins on a page bring each its own
 * React, so the themes of one do not reach the other. The key has the version
 * of the shape: change it with the shape.
 */
const KEY = Symbol.for("@middag-io/react/themes/1");
const stores = ((globalThis as { [KEY]?: WeakMap<object, ThemeStore> })[KEY] ??= new WeakMap());

function createStore(): ThemeStore {
  const themes = new Map([CLASSIC, MIDDAG].map((theme) => [theme.id, theme]));
  return {
    themes,
    listeners: new Set(),
    list: Object.freeze([...themes.values()]),
    context: createContext(CLASSIC),
  };
}

let store = stores.get(createContext);
if (!store) stores.set(createContext, (store = createStore()));
const { themes, listeners, context } = store;
const current = store;

export const ThemeContext = context;

const NAME = /^[a-z][a-z0-9-]*$/;
/** One class. The CSS of the package finds a theme by the `theme-` in it. */
const isThemeClass = (name: string) => /^[\w-]+$/.test(name) && /theme-./.test(name);

/**
 * Registers a theme, or registers it again with other variations. It can come
 * before or after the screen is drawn. Load the CSS of the theme yourself.
 *
 * Throws on a name or a class that cannot be one, and on the two names of this
 * package: `classic` is the screen with no theme, and has to stay that.
 */
export function registerTheme(definition: ThemeDefinition): void {
  const { id, className = `theme-${id}` } = definition;
  if (!NAME.test(id)) {
    throw new Error(
      `[@middag-io/react] registerTheme: "${id}" is not a theme name. Use lowercase letters, digits and "-", starting with a letter.`,
    );
  }
  if ((THEME_IDS as readonly string[]).includes(id)) {
    throw new Error(
      `[@middag-io/react] registerTheme: "${id}" is a theme of this package. Register yours with another name.`,
    );
  }
  if (!isThemeClass(className)) {
    throw new Error(
      `[@middag-io/react] registerTheme: "${className}" is not a class for the theme "${id}". Use one class with "theme-" in it, like "theme-${id}".`,
    );
  }
  const theme: ThemeOverrides = {
    id,
    className,
    badge: filled(CLASSIC.badge, definition.badge),
    button: filled(CLASSIC.button, definition.button),
    tabs: filled(CLASSIC.tabs, definition.tabs),
    table: filled(CLASSIC.table, definition.table),
    card: filled(CLASSIC.card, definition.card),
    sidebar: filled(CLASSIC.sidebar, definition.sidebar),
  };
  themes.set(id, frozen(theme));
  current.list = Object.freeze([...themes.values()]);
  listeners.forEach((listener) => listener());
}

/** Every theme that can be chosen: the two of this package, then the registered ones. */
export function getThemes(): readonly ThemeOverrides[] {
  return current.list;
}

/** A theme by its name. A name that nobody registered gives `classic`. */
export function getThemeOverrides(id: ThemeName): ThemeOverrides {
  return themes.get(id) ?? CLASSIC;
}

/** Calls back after each registration. Returns the function that stops it. */
export function onThemesChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
