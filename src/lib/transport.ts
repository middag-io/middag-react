/**
 * The transport port: the way out of a page. Every component asks here to open,
 * send or load again, and never knows who carries it.
 *
 * A connector is an object with the shape of {@link Transport}. This file is
 * plain TypeScript with no React in it, so a connector needs none either; what
 * React needs from the port is in `transport-react.tsx`.
 */

export type VisitMethod = "get" | "post" | "put" | "patch" | "delete";

export type VisitData = object | FormData | null | undefined;

export interface VisitProgress {
  /** From 0 to 100; absent when the total is not known. */
  percentage?: number;
}

export interface VisitOptions {
  method?: VisitMethod;
  data?: VisitData;
  /** Load only these page props again, and keep the rest of the page. */
  only?: string[];
  /** Take the place of the current history entry. */
  replace?: boolean;
  /**
   * Keep the page mounted when the answer is the same page. `router.post`,
   * `put`, `patch` and `delete` ask for it by default, so a refused save never
   * loses what was typed.
   */
  preserveState?: boolean;
  preserveScroll?: boolean;
  /** Keep the validation errors of the page: a part that loads by itself says nothing about them. */
  preserveErrors?: boolean;
  /** Send as multipart, as a file needs. */
  forceFormData?: boolean;
  headers?: Record<string, string>;
  /** Stops the visit when it is aborted. */
  signal?: AbortSignal;
  onSuccess?: () => void;
  /** The server refused the values, by field. */
  onError?: (errors: Record<string, string>) => void;
  /**
   * The server took what was sent, and its answer is a page that only the
   * browser can open. It comes right before the browser leaves, instead of
   * `onSuccess`, and only when the server said that it took it: a session that
   * ended sends the person to another page too, with nothing saved.
   *
   * It also comes, before `onFinish`, when the server took it and the person
   * stays on the page: see `arrived`.
   */
  onAccepted?: () => void;
  /**
   * For a `reload` with `only`: gets the props that came, before the page takes
   * any of them. With `false` the page stays as it is, and the request ends with
   * `onCancel` and `onFinish`. Not called when the answer has no props.
   */
  mayShow?: (props: Record<string, unknown>) => boolean;
  /**
   * Another visit took its place, `signal` stopped it, `mayShow` refused the
   * props, or the page stayed when the server sent it to another one: see
   * `sentAway`.
   */
  onCancel?: () => void;
  onProgress?: (progress?: VisitProgress) => void;
  /** Always the last one, whatever the outcome. */
  onFinish?: () => void;
}

export interface TransportEvents {
  /**
   * The page is about to be left, or to load again where it is (`partial`). It
   * covers the back and forward buttons too, as a `get`. A listener that
   * returns `false` stops it: the visit ends there, with `onCancel` and
   * `onFinish`, and `again` starts the same one, for who stopped it only to ask
   * first. A prefetch is not announced.
   */
  before: { url: string; method: VisitMethod; partial: boolean; again: () => void };
  start: Record<string, never>;
  /**
   * The server took what a visit sent, and its answer is another page, at `url`.
   * Nothing changed on the screen yet. A listener that returns `false` holds the
   * answer until it calls `go`, which opens the page, or `stay`, which ends the
   * visit there, with `onAccepted` and `onFinish`. Never told of a `get`, nor
   * when the server refused the values.
   */
  arrived: { url: string; go: () => void; stay: () => void };
  /**
   * The server answered with another page, at `url`, such as the one of the
   * sign-in after the session ended, what only loads this page or a part of it
   * again (`get`), or a save that it did not say it took. Nothing changed on the
   * screen yet. A listener that returns `false` keeps the page as it is, and the
   * request ends there, with `onCancel` and `onFinish`. Of a reload, never told
   * while a save is on its way: that page is not opened then.
   */
  sentAway: { url: string; method: VisitMethod };
  finish: { outcome: "completed" | "interrupted" | "failed" };
  /** Another page is on the screen. */
  navigate: Record<string, never>;
  /** The server answered with an error that is no page. */
  httpException: { status: number };
  /**
   * The server has another version of this page, and the answer to a request of
   * `method` was to load the whole page again. A listener that returns `false`
   * keeps the page as it is, and the request ends there. `partial` is the
   * request of a part that loads again, and not of the visit that somebody
   * asked for.
   */
  outdated: { method: VisitMethod; partial: boolean };
  /** The request never completed. */
  networkError: { error: Error };
}

export type TransportListener<K extends keyof TransportEvents> = (
  detail: TransportEvents[K],
) => boolean | void;

/** What the server sent for the page on the screen. */
export interface TransportPage {
  props: Record<string, unknown>;
  url: string;
}

const waitingForPage = new Set<() => void>();

/** Runs once, after the components have the next page, or the new props of this one. */
export function oncePageShown(run: () => void): void {
  waitingForPage.add(run);
}

/** The provider of the page calls it after each time it is drawn. */
export function pageShown(): void {
  const runs = [...waitingForPage];
  waitingForPage.clear();
  runs.forEach((run) => run());
}

/** The addresses it receives are of this site: see {@link visitElsewhere}. */
export interface Transport {
  visit(url: string, options?: VisitOptions): void;
  /** Loads the current page again; the page stays mounted, and other visits go on. */
  reload(options?: VisitOptions): void;
  /** Returns the function that removes the listener. */
  on<K extends keyof TransportEvents>(event: K, listener: TransportListener<K>): () => void;
  /** Loads a page before somebody asks for it. */
  prefetch?(url: string): void;
  /** Keeps a value with the current history entry. */
  remember?(key: string, value: unknown): void;
  restore?(key: string): unknown;
}

let current: Transport | null = null;

/** Sets who carries the visits of this copy of the library. */
export function setTransport(transport: Transport | null): void {
  current = transport;
}

export function getTransport(): Transport {
  if (!current) {
    throw new Error(
      "[@middag-io/react] No transport. Call connect() of @middag-io/react-inertia/moodle or /wordpress in the entry file, or setTransport() with a connector of your own.",
    );
  }
  return current;
}

export interface PollOptions {
  /** Go on at full speed while the tab is hidden. */
  keepAlive?: boolean;
}

export interface PollHandle {
  stop: () => void;
}

/** A poll with no answer in this time is always stopped, unless the interval is longer. */
const LONGEST_POLL_MS = 60_000;

/** While the tab is hidden, one poll in this many goes out. */
const HIDDEN_EVERY = 10;

/** Whether the address is of this site. Only those are for a connector. */
export function isOwnAddress(url: string): boolean {
  return addressOf(url)?.origin === window.location.origin;
}

/** What the browser may open by itself: never an address that is code. */
export function isForBrowser(url: string): boolean {
  return ["http:", "https:", "mailto:", "tel:"].includes(addressOf(url)?.protocol ?? "");
}

function addressOf(url: string): URL | null {
  try {
    return new URL(url, window.location.href);
  } catch {
    return null;
  }
}

/**
 * A request of a connector carries what is only for this site, so an address
 * of another one never goes through it: the browser opens a `get`, and nothing
 * is sent there. The port asks this before the connector, and a connector asks
 * it again, for who calls it directly.
 *
 * @returns whether the address was of another site, and so nothing is left to do
 *
 * @throws Error for what would send something to another site
 */
export function visitElsewhere(url: string, options: VisitOptions = {}): boolean {
  if (isOwnAddress(url)) return false;

  const { method = "get", data, replace, onFinish } = options;
  const target = addressOf(url);
  if (method !== "get" || target === null || !isForBrowser(url)) {
    onFinish?.();
    throw new Error(
      `[@middag-io/react] Refused to ${method === "get" ? "open" : `send a ${method} to`} an address that is not of this site: ${target?.origin ?? "it is not an address"}. Send it from the server.`,
    );
  }

  for (const [name, value] of Object.entries(data ?? {})) {
    target.searchParams.append(name, String(value));
  }
  if (replace) window.location.replace(target);
  else window.location.assign(target);
  onFinish?.();
  return true;
}

function visit(url: string, options?: VisitOptions): void {
  if (!visitElsewhere(url, options)) getTransport().visit(url, options);
}

export const router = {
  visit: (url: string, options?: VisitOptions) => visit(url, options),
  get: (url: string, data?: VisitData, options?: VisitOptions) =>
    visit(url, { ...options, method: "get", data }),
  post: (url: string, data?: VisitData, options?: VisitOptions) =>
    visit(url, { preserveState: true, ...options, method: "post", data }),
  put: (url: string, data?: VisitData, options?: VisitOptions) =>
    visit(url, { preserveState: true, ...options, method: "put", data }),
  patch: (url: string, data?: VisitData, options?: VisitOptions) =>
    visit(url, { preserveState: true, ...options, method: "patch", data }),
  delete: (url: string, options?: VisitOptions) =>
    visit(url, { preserveState: true, ...options, method: "delete" }),
  reload: (options?: VisitOptions) => getTransport().reload(options),
  on: <K extends keyof TransportEvents>(event: K, listener: TransportListener<K>) =>
    getTransport().on(event, listener),

  /**
   * Reloads at an interval, one request at a time. One that is still running when
   * the next is due is stopped, so a server that hangs never ends the polling, and
   * the next one gets twice the time. Without that, a server slower than the
   * interval would have every request stopped, and the page would never change.
   */
  poll(
    intervalMs: number,
    options: Omit<VisitOptions, "signal"> = {},
    { keepAlive = false }: PollOptions = {},
  ): PollHandle {
    let running: AbortController | null = null;
    let hidden = 0;
    /** In intervals: how long a request may take, and for how long this one runs. */
    let patience = 1;
    let taken = 0;
    const mostPatience = Math.max(1, Math.ceil(LONGEST_POLL_MS / intervalMs));
    const timer = setInterval(() => {
      taken += 1;
      hidden = document.hidden && !keepAlive ? hidden + 1 : 0;
      if (hidden > 0 && hidden % HIDDEN_EVERY !== 1) return;
      if (running) {
        if (taken < patience) return;
        patience = Math.min(patience * 2, mostPatience);
        running.abort();
      }
      const mine = new AbortController();
      running = mine;
      taken = 0;
      getTransport().reload({
        preserveErrors: true,
        ...options,
        signal: mine.signal,
        onFinish: () => {
          if (running === mine) {
            running = null;
            // The next one gets the time that this one needed, and not the longest ever.
            // One that was stopped needed more: some transports end it right here.
            if (!mine.signal.aborted) patience = taken + 1;
          }
          options.onFinish?.();
        },
      });
    }, intervalMs);
    return {
      stop: () => {
        clearInterval(timer);
        // Its answer is about a page that may not be on the screen any more.
        const last = running;
        running = null;
        last?.abort();
      },
    };
  },
};
