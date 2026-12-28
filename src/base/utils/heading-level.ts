/**
 * Heading levels computed from the position on the page.
 *
 * A component does not know where it is used, so a fixed `h3` skips a level in
 * one page and repeats one in another. Whoever draws a title says, to what is
 * inside it, that the next heading is one level deeper; whoever draws a heading
 * asks which level is next. The page title is the `h1`, so the first level is 2.
 *
 * The level computed here is the default. The `headingLevel` prop of a
 * component is the way to change it.
 */

import { createContext, createElement, useContext, type ReactElement, type ReactNode } from "react";

/** Heading levels a component can render (level 1 is the page title). */
export type HeadingLevel = 2 | 3 | 4 | 5 | 6;

const HeadingLevelContext = createContext<HeadingLevel>(2);

/** The level below `level`. Level 6 is the last one, so it stays at 6. */
export function deeperHeadingLevel(level: HeadingLevel): HeadingLevel {
  return Math.min(6, level + 1) as HeadingLevel;
}

/** The level of the next heading at this position, or `override` when given. */
export function useHeadingLevel(override?: HeadingLevel): HeadingLevel {
  const level = useContext(HeadingLevelContext);
  return override ?? level;
}

export interface HeadingLevelProviderProps {
  /** Level of the next heading inside. */
  level: HeadingLevel;
  children: ReactNode;
}

/** Says which level the next heading inside it takes. */
export function HeadingLevelProvider({ level, children }: HeadingLevelProviderProps): ReactElement {
  return createElement(HeadingLevelContext.Provider, { value: level }, children);
}
