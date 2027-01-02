/**
 * The browsers that the suites of the `browsers` project drive.
 *
 * All of them by default. `TEST_ENGINE=firefox` keeps one: CI gives each
 * browser a job of its own, so that they run at the same time. The jobs are the
 * `engine` list of .github/workflows/ci.yml, and
 * tests/scripts/ci-engines.test.ts fails when that list and this one differ.
 */
import { chromium, firefox, webkit, type BrowserType } from "playwright-core";

export type Engine = readonly [name: string, type: BrowserType];

export const ALL_ENGINES: readonly Engine[] = [
  ["chromium", chromium],
  ["firefox", firefox],
  ["webkit", webkit],
];

/** The engine with this name, or all of them without one. A wrong name is an error, not an empty run. */
export function enginesFor(name: string | undefined): readonly Engine[] {
  if (!name) return ALL_ENGINES;
  const chosen = ALL_ENGINES.filter(([engine]) => engine === name);
  if (chosen.length === 0) {
    const known = ALL_ENGINES.map(([engine]) => engine).join(", ");
    throw new Error(`TEST_ENGINE is "${name}". Use one of: ${known}.`);
  }
  return chosen;
}

export const ENGINES = enginesFor(process.env.TEST_ENGINE);
