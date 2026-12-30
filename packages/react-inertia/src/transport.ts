/** The Inertia connector of the transport port of `@middag-io/react`. */
import { router } from "@inertiajs/core";
import {
  visitElsewhere,
  type Transport,
  type TransportEvents,
  type TransportListener,
  type VisitOptions,
} from "@middag-io/react";

type InertiaOptions = NonNullable<Parameters<typeof router.visit>[1]>;

/** The names are the same; only what stops a visit is asked in another way. */
function toInertia({ signal, data, ...options }: VisitOptions): InertiaOptions {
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

/** Asks who listens to `before`, for a way out that is not a visit of Inertia. */
export function mayLeave(url: string): boolean {
  const detail: TransportEvents["before"] = { url, method: "get", partial: false };
  return [...leaving].every((listener) => listener(detail) !== false);
}

type Subscribe = {
  [K in keyof TransportEvents]: (listener: TransportListener<K>) => () => void;
};

const subscribe: Subscribe = {
  before(listener) {
    leaving.add(listener);
    const off = router.on("before", ({ detail: { visit } }) => {
      if (visit.prefetch) return undefined;
      const partial = visit.only.length > 0 || visit.except.length > 0;
      return listener({ url: visit.url.href, method: visit.method, partial }) === false
        ? false
        : undefined;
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
  networkError: (listener) =>
    router.on("networkError", ({ detail }) => void listener({ error: detail.error })),
};

export const inertiaTransport: Transport = {
  visit: (url, options = {}) => {
    if (!visitElsewhere(url, options)) router.visit(url, toInertia(options));
  },
  reload: (options = {}) => void router.reload(toInertia(options)),
  on: (event, listener) => subscribe[event](listener),
  prefetch: (url) => {
    if (new URL(url, window.location.href).origin === window.location.origin) router.prefetch(url);
  },
  remember: (key, value) => router.remember(value, key),
  restore: (key) => router.restore(key),
};
