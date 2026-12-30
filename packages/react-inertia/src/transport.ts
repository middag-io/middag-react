/** The Inertia connector of the transport port of `@middag-io/react`. */
import { http, HttpCancelledError, HttpResponseError, router } from "@inertiajs/core";
import {
  visitElsewhere,
  type Transport,
  type TransportEvents,
  type TransportListener,
  type VisitMethod,
  type VisitOptions,
} from "@middag-io/react";

type InertiaOptions = NonNullable<Parameters<typeof router.visit>[1]>;

/** The names are the same; only what stops a visit is asked in another way. */
function toInertia({ signal, data, onAccepted: _, ...options }: VisitOptions): InertiaOptions {
  return {
    ...(options as InertiaOptions),
    ...(data ? { data: data as InertiaOptions["data"] } : {}),
    ...(signal
      ? {
          onCancelToken: ({ cancel }) => {
            if (signal.aborted) cancel();
            else signal.addEventListener("abort", cancel, { once: true });
          },
        }
      : {}),
  };
}

const leaving = new Set<TransportListener<"before">>();

/** The visit that this connector is starting: the event of Inertia has none of its callbacks. */
let starting: { again: () => void; reload: boolean; stopped: boolean } | null = null;

/** Starts a visit, and ends it when somebody stops it before it begins. */
function begin(options: VisitOptions, send: () => void, again: () => void, reload = false): void {
  const mine = { again, reload, stopped: false };
  starting = mine;
  try {
    send();
  } finally {
    starting = null;
  }
  if (mine.stopped) {
    options.onCancel?.();
    options.onFinish?.();
  }
}

/** Asks who listens to `before`, for a way out that is not a visit of Inertia. */
export function mayLeave(url: string, again: () => void): boolean {
  const detail: TransportEvents["before"] = { url, method: "get", partial: false, again };
  return [...leaving].every((listener) => listener(detail) !== false);
}

const withoutHash = (url: string) => new URL(url, window.location.href).href.split("#")[0];

/** Where the server sends the browser with a full load, and whether it took what was sent. */
function fullLoad(error: unknown): { place: string; accepted: boolean } | null {
  if (!(error instanceof HttpResponseError) || error.response.status !== 409) return null;
  const { headers } = error.response;
  const place = headers["x-inertia-location"];
  return place ? { place, accepted: headers["x-middag-accepted"] === "1" } : null;
}

/** Tells the save that it was taken, when the answer to it is a full load. */
function tellAccepted(url: string, options: VisitOptions): VisitOptions {
  const { onAccepted, onFinish, method = "get" } = options;
  if (!onAccepted || method === "get") return options;
  const off = http.onError((error) => {
    if (withoutHash(error.url ?? "") === withoutHash(url) && fullLoad(error)?.accepted) {
      onAccepted();
    }
  });
  return {
    ...options,
    onFinish: () => {
      off();
      onFinish?.();
    },
  };
}

/**
 * Inertia loads the whole page again when the server answers that this page is
 * of an old version. This one asks before.
 */
function watchVersion(listener: TransportListener<"outdated">): () => void {
  /** The addresses that something is being sent to. */
  const sending = new Map<string, VisitMethod>();
  const offStart = router.on("start", ({ detail: { visit } }) => {
    if (visit.method !== "get") sending.set(withoutHash(visit.url.href), visit.method);
  });
  const offFinish = router.on("finish", ({ detail: { visit } }) => {
    if (visit.method !== "get") sending.delete(withoutHash(visit.url.href));
  });
  const offError = http.onError((error) => {
    const load = fullLoad(error);
    // Another place is where the server sends the person, and not a new version.
    if (!load || load.accepted) return;
    if (withoutHash(load.place) !== withoutHash(window.location.href)) return;
    const method = sending.get(withoutHash(error.url ?? "")) ?? "get";
    if (listener({ method }) === false) throw new HttpCancelledError(undefined, error.url);
  });
  return () => {
    offStart();
    offFinish();
    offError();
  };
}

type Subscribe = {
  [K in keyof TransportEvents]: (listener: TransportListener<K>) => () => void;
};

const subscribe: Subscribe = {
  before(listener) {
    leaving.add(listener);
    const off = router.on("before", ({ detail: { visit } }) => {
      if (visit.prefetch) return undefined;
      const mine = starting;
      const goes = listener({
        url: visit.url.href,
        method: visit.method,
        partial: mine?.reload || visit.only.length > 0 || visit.except.length > 0,
        again: mine?.again ?? (() => void router.visit(visit.url, visit)),
      });
      if (goes !== false) return undefined;
      if (mine) mine.stopped = true;
      return false;
    });
    return () => {
      leaving.delete(listener);
      off();
    };
  },
  start: (listener) => router.on("start", () => void listener({})),
  finish: (listener) =>
    router.on("finish", ({ detail: { visit } }) => {
      const outcome = visit.completed ? "completed" : visit.interrupted ? "interrupted" : "failed";
      listener({ outcome });
    }),
  navigate: (listener) => router.on("navigate", () => void listener({})),
  httpException: (listener) =>
    router.on(
      "httpException",
      ({ detail }) => void listener({ status: Number(detail.response.status) }),
    ),
  outdated: watchVersion,
  networkError: (listener) =>
    router.on("networkError", ({ detail }) => void listener({ error: detail.error })),
};

export const inertiaTransport: Transport = {
  visit: (url, options = {}) => {
    if (visitElsewhere(url, options)) return;
    const mine = tellAccepted(url, options);
    begin(
      mine,
      () => void router.visit(url, toInertia(mine)),
      () => inertiaTransport.visit(url, options),
    );
  },
  reload: (options = {}) =>
    begin(
      options,
      () => void router.reload(toInertia(options)),
      () => inertiaTransport.reload(options),
      true,
    ),
  on: (event, listener) => subscribe[event](listener),
  prefetch: (url) => {
    if (new URL(url, window.location.href).origin === window.location.origin) router.prefetch(url);
  },
  remember: (key, value) => router.remember(value, key),
  restore: (key) => router.restore(key),
};
