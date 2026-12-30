/**
 * What only the host knows about its page: where its top bar is, and how it says
 * that it is dark. The library knows no host by name, so the connector of the
 * host tells it once, in the entry file.
 *
 * It is kept on `globalThis`: `theme/host-layout-detector` and `theme/appearance`
 * are built as modules of their own, and every plugin of a page is on the same host.
 */

export interface HostPage {
  /** Selectors of the top bar of the host; the first one found is measured. */
  header?: readonly string[];
  /** Signs that the page of the host is dark, besides the ones many pages use. */
  dark?: {
    /** Classes of `<html>` or `<body>`. */
    classes?: readonly string[];
    /** Attributes of `<html>` or `<body>`, with the value that says dark. */
    attributes?: Readonly<Record<string, string>>;
    /** Keys of `localStorage`, with the values that say dark, in lower case. */
    storage?: Readonly<Record<string, readonly string[]>>;
  };
}

const KEY = Symbol.for("@middag-io/react/host-page");
const store = globalThis as { [KEY]?: HostPage };

/** Call it before the app reads the theme or the height of the top bar. */
export function describeHostPage(page: HostPage): void {
  store[KEY] = page;
}

export function hostPage(): HostPage {
  return store[KEY] ?? {};
}
