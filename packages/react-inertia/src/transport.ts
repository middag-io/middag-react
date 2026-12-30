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

/** The visits of the page that are on their way, and the one that the browser is opening. */
const onTheWay = new Set<{ address: string }>();

/** Whether an answer about the page on the screen came while another one is on its way. */
const isLate = (error: { url?: string }) =>
  onTheWay.size > 0 &&
  ![...onTheWay].some(({ address }) => address === withoutHash(error.url ?? ""));

const NEXT_ACTS = ["pointerdown", "keydown"] as const;

/**
 * Watches the answers while a visit of the page is on its way, and tells it when
 * the server took what it sent. A part that updates by itself may hear in the
 * meantime that the page is of an old version: Inertia would load this page
 * again in the place of the one that the person asked for, so that answer ends
 * there.
 *
 * @returns the options to send, and the function that sends the visit
 */
function follow(url: string, options: VisitOptions) {
  const { onAccepted, onFinish, method = "get" } = options;
  const mine = { address: withoutHash(url) };
  let leaves = false;
  const off = http.onError((error) => {
    const load = fullLoad(error);
    if (!load) return;
    if (withoutHash(error.url ?? "") === mine.address) {
      leaves = true;
      if (load.accepted && method !== "get") onAccepted?.();
    } else if (
      isLate(error) &&
      !load.accepted &&
      withoutHash(load.place) === withoutHash(window.location.href)
    ) {
      throw new HttpCancelledError(undefined, error.url);
    }
  });
  const stay = () => {
    off();
    onTheWay.delete(mine);
    NEXT_ACTS.forEach((act) => window.removeEventListener(act, stay, true));
  };

  return {
    options: {
      ...options,
      onFinish: () => {
        // With a full load the browser is still leaving, until the person goes on here.
        if (!leaves) stay();
        else NEXT_ACTS.forEach((act) => window.addEventListener(act, stay, true));
        onFinish?.();
      },
    },
    send: (visit: () => void) => {
      // The data of a `get` goes in the address, and only Inertia knows how.
      const offBefore = router.on("before", ({ detail }) => {
        mine.address = withoutHash(detail.visit.url.href);
      });
      onTheWay.add(mine);
      try {
        visit();
      } finally {
        offBefore();
      }
    },
  };
}

/**
 * Inertia loads the whole page again when the server answers that this page is
 * of an old version. This one asks before.
 */
function watchVersion(listener: TransportListener<"outdated">): () => void {
  /** The addresses of the visits on their way, but not of a part that loads again. */
  const visits = new Map<string, VisitMethod>();
  const isPart = (visit: { async: boolean; only: string[]; except: string[] }) =>
    visit.async || visit.only.length > 0 || visit.except.length > 0;
  const offStart = router.on("start", ({ detail: { visit } }) => {
    if (!isPart(visit)) visits.set(withoutHash(visit.url.href), visit.method);
  });
  const offFinish = router.on("finish", ({ detail: { visit } }) => {
    if (!isPart(visit)) visits.delete(withoutHash(visit.url.href));
  });
  const offError = http.onError((error) => {
    const load = fullLoad(error);
    // Another place is where the server sends the person, and not a new version.
    if (!load || load.accepted) return;
    if (withoutHash(load.place) !== withoutHash(window.location.href)) return;
    const address = withoutHash(error.url ?? "");
    if (isLate(error)) throw new HttpCancelledError(undefined, error.url);
    const method = visits.get(address);
    if (listener({ method: method ?? "get", partial: !method }) === false)
      throw new HttpCancelledError(undefined, error.url);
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
    const mine = follow(url, options);
    begin(
      mine.options,
      () => mine.send(() => void router.visit(url, toInertia(mine.options))),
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
