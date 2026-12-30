import { connectHost } from "./connect";

export { InertiaProvider } from "./provider";
export { inertiaTransport } from "./transport";

/**
 * Connects the library to Inertia inside WordPress. Call it once in the entry
 * file, before `createInertiaApp()`.
 *
 * @returns the function that stops watching the back and forward buttons
 */
export function connect(): () => void {
  return connectHost({
    header: ["#wpadminbar"],
    dark: {
      attributes: { "data-wp-dark": "true" },
      storage: { "wp-dark-mode": ["true", "1", "dark"], flavor: ["dark"] },
    },
  });
}
