import { connectHost } from "./connect";

export { InertiaProvider } from "./provider";
export { inertiaTransport } from "./transport";

/**
 * Connects the library to Inertia inside Moodle. Call it once in the entry
 * file, before `createInertiaApp()`.
 *
 * @returns the function that stops watching the back and forward buttons
 */
export function connect(): () => void {
  return connectHost({
    header: ["nav.navbar", '[data-region="navbar"]'],
    dark: {
      // Boost Plus.
      classes: ["bp-dark"],
      attributes: { "data-moodle-theme-mode": "dark" },
      storage: {
        "moodle-theme-mode": ["dark"],
        "boost-dark-mode": ["true", "1"],
        "moove-dark-mode": ["true", "1"],
      },
    },
  });
}
