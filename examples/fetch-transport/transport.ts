/**
 * A connector with no Inertia and no React: the browser's fetch and history.
 *
 * The server answers a page as JSON when `Accept` asks for it, sends only the
 * props that `X-Only` names, redirects after a save, and refuses values with a
 * 422 that has `errors`. For a page that is not of this app, it answers with its
 * address in `X-Full-Load`, and with `X-Accepted: 1` when that comes after a save
 * that it took. `fetch` does not say how much of a file was sent, so
 * this connector never calls `onProgress`.
 */
import {
  visitElsewhere,
  type Transport,
  type TransportEvents,
  type TransportListener,
  type TransportPage,
  type VisitOptions,
} from "@middag-io/react";

export interface Page extends TransportPage {
  /** Props that the server left for later. */
  later?: string[];
}

/** The page on the screen; a new `id` is a page that starts from zero. */
export interface Screen {
  page: Page;
  id: number;
}

type HistoryMode = "push" | "replace" | "none";
type Event = keyof TransportEvents;

function bodyOf({ data, forceFormData }: VisitOptions): { body: BodyInit; json: boolean } {
  if (data instanceof FormData) return { body: data, json: false };
  if (!forceFormData) return { body: JSON.stringify(data ?? {}), json: true };
  const form = new FormData();
  for (const [name, value] of Object.entries(data ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item != null) form.append(name, item instanceof Blob ? item : String(item));
    }
  }
  return { body: form, json: false };
}

const addressOf = (url: string) => {
  const { pathname, search } = new URL(url, window.location.href);
  return pathname + search;
};

export function createFetchTransport(first: Page) {
  const listeners = new Map<Event, Set<TransportListener<Event>>>();
  const watchers = new Set<() => void>();
  const kept = new Map<string, unknown>();
  let screen: Screen = { page: first, id: 0 };
  /** The one visit that changes the page; the reloads of a part run beside it. */
  let leaving: AbortController | null = null;
  let entry = 0;
  let returning = false;

  function emit<K extends Event>(event: K, detail: TransportEvents[K]): boolean {
    let go = true;
    for (const listener of listeners.get(event) ?? []) {
      if ((listener as TransportListener<K>)(detail) === false) go = false;
    }
    return go;
  }

  /** Asks who has a text that would be lost before the page that a save answered with opens. */
  function mayOpen(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      const go = () => resolve(true);
      if (emit("arrived", { url, go, stay: () => resolve(false) })) go();
    });
  }

  function show(page: Page, keepMounted: boolean) {
    screen = { page, id: keepMounted ? screen.id : screen.id + 1 };
    watchers.forEach((tell) => tell());
  }

  /** @returns whether somebody stopped it before it began */
  function open(
    url: string,
    options: VisitOptions,
    history: HistoryMode,
    background = false,
    again: () => void = () => void open(url, options, history, background),
  ) {
    const target = new URL(url, window.location.href);
    const method = options.method ?? "get";
    const partial = background || options.only !== undefined;
    if (!emit("before", { url: target.href, method, partial, again })) {
      options.onCancel?.();
      options.onFinish?.();
      return false;
    }
    void load(target, options, history, background);
    return true;
  }

  async function load(
    target: URL,
    options: VisitOptions,
    history: HistoryMode,
    background: boolean,
  ) {
    const { only, method = "get" } = options;
    const mine = new AbortController();
    const stop = () => mine.abort();
    options.signal?.addEventListener("abort", stop, { once: true });
    if (options.signal?.aborted) stop();
    if (!background) {
      leaving?.abort();
      leaving = mine;
    }

    const from = addressOf(screen.page.url);
    /** Whether the page that the server answered with opens, when nobody asked to leave. */
    const maySend = (url: string) => {
      if (method === "get" && !background && !only) return true;
      // Only the answer to the visit on its way says where the person goes.
      if (method === "get" && leaving && leaving !== mine) return false;
      return emit("sentAway", { url: new URL(url, window.location.href).href, method });
    };
    /** Ends this visit here, as one that was stopped. */
    const stay = () => {
      mine.abort();
      mine.signal.throwIfAborted();
    };

    let outcome: TransportEvents["finish"]["outcome"] = "failed";
    emit("start", {});
    try {
      const headers = new Headers({ Accept: "application/json", ...options.headers });
      if (only) headers.set("X-Only", only.join(","));
      let body: BodyInit | undefined;
      if (method === "get") {
        for (const [name, value] of Object.entries(options.data ?? {})) {
          target.searchParams.set(name, String(value));
        }
      } else {
        const sent = bodyOf(options);
        body = sent.body;
        if (sent.json) headers.set("Content-Type", "application/json");
        // Read now, and not when the form was drawn: a new sign-in brings another one.
        const { csrfToken } = screen.page.props;
        if (typeof csrfToken === "string") headers.set("X-CSRF-Token", csrfToken);
      }
      const response = await fetch(target, {
        method: method.toUpperCase(),
        // What this connector sends is for this site only. The browser refuses
        // another one, also when the server redirects there, before it asks.
        mode: "same-origin",
        headers,
        body,
        signal: mine.signal,
      });

      const isJson = response.headers.get("Content-Type")?.includes("json");
      const place =
        response.headers.get("X-Full-Load") ??
        // The server sent the request to a page that is not of this app.
        (response.ok && response.redirected && !isJson ? response.url : null);
      if (place) {
        const { href, protocol } = new URL(place, window.location.href);
        const accepted = method !== "get" && response.headers.get("X-Accepted") === "1";
        if (!accepted && !maySend(href)) stay();
        const goes = !accepted || (await mayOpen(href));
        if (accepted) options.onAccepted?.();
        if (goes && /^https?:$/.test(protocol)) window.location.assign(href);
        outcome = "completed";
      } else if (response.status === 422) {
        const { errors } = (await response.json()) as { errors: Record<string, string> };
        options.onError?.(errors);
      } else if (!response.ok) {
        emit("httpException", { status: response.status });
      } else {
        const page = (await response.json()) as Page;
        const same = addressOf(page.url) === addressOf(screen.page.url);
        if (method !== "get" && !same) {
          const goes = await mayOpen(new URL(page.url, window.location.href).href);
          mine.signal.throwIfAborted();
          if (!goes) {
            options.onAccepted?.();
            outcome = "completed";
            return;
          }
        }
        const left = from !== addressOf(screen.page.url);
        const moved = addressOf(page.url) !== addressOf(target.href);
        const sent = method === "get" && moved && !same && !left;
        if (sent && !maySend(page.url)) stay();
        if (sent && only) {
          // It came with only a part of its props.
          window.location.assign(page.url);
        } else if (only || (background && left)) {
          if (options.mayShow?.(page.props) === false) stay();
          // A part of a page that is no longer on the screen has no place to go.
          if (only && same) {
            show({ ...screen.page, props: { ...screen.page.props, ...page.props } }, true);
          }
        } else {
          if (history === "push" && !same) {
            window.history.pushState({ entry: ++entry }, "", page.url);
          } else if (history !== "none" || !same) {
            // What loads again may be sent to another page: the address is of that one.
            window.history.replaceState({ entry }, "", page.url);
          }
          show(page, same && options.preserveState === true);
          emit("navigate", {});
          loadLater(page);
        }
        outcome = "completed";
        options.onSuccess?.();
      }
    } catch (error) {
      if (mine.signal.aborted) {
        outcome = "interrupted";
        options.onCancel?.();
      } else {
        emit("networkError", { error: error as Error });
      }
    } finally {
      options.signal?.removeEventListener("abort", stop);
      if (leaving === mine) leaving = null;
      emit("finish", { outcome });
      options.onFinish?.();
    }
  }

  function loadLater({ url, later }: Page) {
    if (later?.length) open(url, { only: later }, "none", true);
  }

  window.history.replaceState({ entry }, "");
  window.addEventListener("popstate", (event) => {
    if (returning) {
      returning = false;
      return;
    }
    const from = entry;
    const to = (event.state as { entry?: number } | null)?.entry ?? 0;
    entry = to;
    const steps = to - from;
    if (open(window.location.href, {}, "none", false, () => window.history.go(steps))) return;
    // Somebody stopped it: back to the entry of the page that stayed.
    entry = from;
    returning = true;
    window.history.go(-steps);
  });

  const transport: Transport = {
    visit: (url, options = {}) => {
      if (!visitElsewhere(url, options)) open(url, options, options.replace ? "replace" : "push");
    },
    reload: (options = {}) =>
      void open(window.location.href, { ...options, preserveState: true }, "none", true),
    on(event, listener) {
      const set = listeners.get(event) ?? new Set();
      listeners.set(event, set);
      set.add(listener as unknown as TransportListener<Event>);
      return () => void set.delete(listener as unknown as TransportListener<Event>);
    },
    remember: (key, value) => void kept.set(`${entry}:${key}`, value),
    restore: (key) => kept.get(`${entry}:${key}`),
  };

  return {
    transport,
    getScreen: () => screen,
    subscribe: (tell: () => void) => {
      watchers.add(tell);
      return () => void watchers.delete(tell);
    },
    /** Loads what the server left for later in the first page. */
    start: () => loadLater(first),
  };
}
