/** The Inertia connector of the transport port of `@middag-io/react`. */
import {
  http,
  HttpCancelledError,
  HttpNetworkError,
  HttpResponseError,
  router,
  type HttpClient,
} from "@inertiajs/core";
import {
  visitElsewhere,
  type Transport,
  type TransportEvents,
  type TransportListener,
  type VisitMethod,
  type VisitOptions,
} from "@middag-io/react";

type InertiaOptions = NonNullable<Parameters<typeof router.visit>[1]>;
type Visit = Parameters<NonNullable<InertiaOptions["onBefore"]>>[0];
type OnVisit = (visit: Visit) => void;

/**
 * The names are the same; only what stops a visit is asked in another way.
 *
 * @param onVisit gets the visit of Inertia before anybody hears of it
 * @param onStop gets what stops the visit, when it starts
 */
function toInertia(
  { signal, data, onAccepted: _, mayShow, ...options }: VisitOptions,
  onVisit: OnVisit,
  onStop?: (stop: () => void) => void,
): InertiaOptions {
  const { onBefore } = options as InertiaOptions;
  const given: InertiaOptions = {
    ...(options as InertiaOptions),
    onBefore: (visit) => {
      onVisit(visit);
      return onBefore?.(visit);
    },
    ...(data ? { data: data as InertiaOptions["data"] } : {}),
    // Who looks at the props first also says that they did not come: no dialog of Inertia over it.
    ...(mayShow ? { onHttpException: () => false } : {}),
    ...(signal || onStop
      ? {
          onCancelToken: ({ cancel }) => {
            onStop?.(cancel);
            if (signal?.aborted) cancel();
            else signal?.addEventListener("abort", cancel, { once: true });
          },
        }
      : {}),
  };
  // An instant visit of Inertia changes the page before the server answers, so
  // nobody could ask about the text. It is not an option of the port.
  delete given.component;
  delete given.pageProps;
  return given;
}

const leaving = new Set<TransportListener<"before">>();

/** The visit that this connector is starting: the event of Inertia has none of its callbacks. */
let starting: { again: () => void; reload: boolean; stopped: boolean } | null = null;

/** Starts a visit, and ends it when somebody stops it before it begins. */
function begin(options: VisitOptions, send: () => void, again: () => void, reload = false): void {
  const mine = { again, reload, stopped: false };
  // Who hears of a visit may start another one, and then others still hear of the first.
  const outer = starting;
  starting = mine;
  try {
    send();
  } finally {
    starting = outer;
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

const arriving = new Set<TransportListener<"arrived">>();

/** Whether to open the page that a save answered with. Who has a text that would be lost asks the person. */
function mayOpen(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const detail = { url, go: () => resolve(true), stay: () => resolve(false) };
    const goes = [...arriving].map((listener) => listener(detail)).every((said) => said !== false);
    if (goes) resolve(true);
  });
}

type Asked = Parameters<HttpClient["request"]>[0];
type Answer = Awaited<ReturnType<HttpClient["request"]>>;
type Check = (coming: Promise<Answer>, asked: Asked) => Promise<Answer>;

const pageOf = ({ data }: Answer) =>
  (typeof data === "string" ? JSON.parse(data) : data) as {
    url: string;
    props?: Record<string, unknown> & { errors?: object };
  };

/** The other page that an answer opens, and whether it came because a value was refused. */
function otherPage(answer: Answer): { url: string; refused: boolean } | null {
  if (!answer.headers["x-inertia"]) return null;
  const { url, props } = pageOf(answer);
  const place = withoutHash(url);
  if (place === withoutHash(window.location.href)) return null;
  return { url: place, refused: Object.keys(props?.errors ?? {}).length > 0 };
}

/** A request that is starting, and who has its answer first. */
interface Expected {
  check: Check;
  /** Another one may start in the same turn. Unknown until Inertia says it. */
  visit?: Visit;
}

const isOf = ({ visit }: Expected, { method, url }: Asked) =>
  visit?.method === method && withoutHash(visit.url.href) === withoutHash(url);

const expected: Expected[] = [];
let installed: { client: HttpClient; takeAway: () => void } | null = null;

/** Puts a client in the place of the one of Inertia, while a request is expected. */
function install(): void {
  const before = http.getClient();
  const client: HttpClient = {
    request: (asked) => {
      // One that throws before it sends ends as any request that failed: Inertia
      // would never end its visit.
      const coming = (async () => before.request(asked))();
      if (installed?.client !== client) return coming;
      const mine = expected.filter((one) => isOf(one, asked)).at(-1);
      if (!mine) return coming;
      // For one request only: the next one may be of anybody.
      forget(mine);
      return mine.check(coming, asked);
    },
  };
  const takeAway = () => {
    installed = null;
    if (http.getClient() === client) http.setClient(before);
  };
  installed = { client, takeAway };
  http.setClient(client);
}

function expectRequest(one: Expected): void {
  if (http.getClient() !== installed?.client) install();
  expected.push(one);
}

function forget(one: Expected): void {
  const at = expected.indexOf(one);
  if (at >= 0) expected.splice(at, 1);
  if (expected.length === 0) installed?.takeAway();
}

/**
 * Starts one request of Inertia, and gives its answer to `check` before Inertia
 * has it. The handlers of Inertia hear every answer, and none says which request
 * it is of; the request itself does, and it starts in the same turn as the visit.
 */
function sendWith(check: Check, start: (onVisit: OnVisit) => void): void {
  const mine: Expected = { check };
  expectRequest(mine);
  try {
    start((visit) => void (mine.visit = visit));
  } finally {
    forget(mine);
  }
}

/** The visits of the page that are on their way, and the one that the browser is opening. */
const onTheWay = new Set<{ address: string; isSave: boolean }>();

const sentAway = new Set<TransportListener<"sentAway">>();

/** With the names of the address in one order and one spelling: a server may write them in another. */
function placeOf(url: string): string {
  const { origin, pathname, searchParams } = new URL(url, window.location.href);
  searchParams.sort();
  return `${origin}${pathname}?${searchParams}`;
}

/** Asks who listens to `sentAway` whether the page that the server answered with opens. */
function maySend(url: string, method: VisitMethod = "get"): boolean {
  const detail = { url: new URL(url, window.location.href).href, method };
  return [...sentAway].map((listener) => listener(detail)).every((said) => said !== false);
}

/** Whether what loads again may take the person to the page that the server answered with. */
const mayBeSent = (url: string): boolean =>
  // The answer to a save is the one that says where the person goes.
  ![...onTheWay].some(({ isSave }) => isSave) && maySend(url);

/**
 * A page that is not of the app, as when the server followed its own redirect to
 * the sign-in. The request does not say its address, so it is the one of this
 * page: the browser that opens it is sent to the same place.
 */
const isForeign = ({ status, headers }: Answer) =>
  status < 300 && !headers["x-inertia"] && /^text\/html/i.test(headers["content-type"] ?? "");

/** Whether the visit that ends now is one that stayed here. */
let staying = false;

/** Ends a visit as one that was stopped, so who asked for it knows. */
function stayHere(stop: () => void, url: string): HttpCancelledError {
  staying = true;
  try {
    stop();
  } finally {
    staying = false;
  }
  return new HttpCancelledError(undefined, url);
}

const isSamePlace = (one: string, two: string) => placeOf(one) === placeOf(two);

/**
 * Nobody asked to leave by what loads again: a part that updates by itself, a
 * table that is sorted, or the whole page. When the server answers with another
 * page, such as the one of the sign-in, who has a text says whether it opens.
 *
 * @param stop ends the visit
 */
function checkReload(stop: () => void = () => {}, mayShow?: VisitOptions["mayShow"]): Check {
  return async (coming, { url: asked }) => {
    const isHere = (url: string) =>
      isSamePlace(asked, url) || isSamePlace(window.location.href, url);
    let answer: Answer;
    try {
      answer = await coming;
    } catch (error) {
      const load = fullLoad(error);
      // The same address is a new version of this page, and `watchVersion` has it.
      if (!load || isHere(load.place) || mayBeSent(load.place)) throw error;
      throw stayHere(stop, asked);
    }
    // To read a page costs time, and a part may come many times in a minute.
    if (sentAway.size === 0 && onTheWay.size === 0 && !mayShow) return answer;
    if (isForeign(answer)) {
      if (mayBeSent(window.location.href)) return answer;
      throw stayHere(stop, asked);
    }
    const next = otherPage(answer);
    if (next && !isHere(next.url)) {
      if (mayBeSent(next.url)) return answer;
      throw stayHere(stop, asked);
    }
    if (mayShow && answer.headers["x-inertia"] && !mayShow(pageOf(answer).props ?? {}))
      throw stayHere(stop, asked);
    return answer;
  };
}

/** The pages that Inertia is loading before somebody asks for them. */
const prefetching = new Set<object>();

/** Notes them down when they start. Returns the function that stops watching. */
function watchPrefetches(): () => void {
  const offStart = router.on("start", ({ detail: { visit } }) => {
    if (visit.prefetch) prefetching.add(visit);
  });
  const offFinish = router.on("finish", ({ detail: { visit } }) => void prefetching.delete(visit));
  return () => {
    offStart();
    offFinish();
    prefetching.clear();
  };
}

/** Whether a visit of Inertia leaves the page where it is, and only loads it or a part of it again. */
const loadsAgain = (visit: { async: boolean; only: string[]; except: string[] }) =>
  visit.async || visit.only.length > 0 || visit.except.length > 0;

/**
 * Inertia loads by itself the props that were left for later, and a screen may
 * call its `router`. Those do not pass by this connector, so it learns of them
 * when they start.
 *
 * @returns the function that stops watching
 */
export function watchReloads(): () => void {
  const offPrefetches = watchPrefetches();
  const offBefore = router.on("before", ({ detail: { visit } }) => {
    // The ones of this connector have their own check.
    if (expected.some((one) => one.visit === visit)) return;
    if (visit.prefetch || visit.method !== "get" || !loadsAgain(visit)) return;
    const mine = { check: checkReload(), visit };
    expectRequest(mine);
    // The request goes out in this same turn, when nobody stops the visit.
    queueMicrotask(() => forget(mine));
  });
  return () => {
    offBefore();
    offPrefetches();
  };
}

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
  const isSave = method !== "get";
  const mine = { address: withoutHash(url), isSave };
  let leaves = false;
  const off = http.onError((error) => {
    const load = fullLoad(error);
    if (!load) return;
    if (withoutHash(error.url ?? "") === mine.address) {
      // The save that the server took is for `checkSave`.
      if (!isSave || !load.accepted) leaves = true;
    } else if (
      isLate(error) &&
      !load.accepted &&
      withoutHash(load.place) === withoutHash(window.location.href)
    ) {
      throw new HttpCancelledError(undefined, error.url);
    }
  });

  let stop: (() => void) | undefined;
  const end = () => {
    leaves = false;
    stop?.();
  };
  const stayOn = () => stayHere(end, url);

  /** Only the answer to this save says that the server took it. */
  const checkSave: Check = async (coming, { method: sent, signal }) => {
    if (sent === "get") return coming;
    const opens = async (place: string) => {
      const goes = await mayOpen(place);
      // The person went elsewhere while the question was open.
      if (signal?.aborted) throw new HttpCancelledError(undefined, url);
      return goes;
    };
    try {
      const answer = await coming;
      if (isForeign(answer) && !maySend(window.location.href, method)) throw stayOn();
      const next = arriving.size > 0 ? otherPage(answer) : null;
      if (!next || next.refused || (await opens(next.url))) return answer;
    } catch (error) {
      const load = fullLoad(error);
      if (!load) throw error;
      if (!load.accepted) {
        // The same address is a new version of this page, and `watchVersion` has it.
        if (isSamePlace(window.location.href, load.place) || maySend(load.place, method))
          throw error;
        throw stayOn();
      }
      leaves = await opens(withoutHash(load.place));
      onAccepted?.();
      if (leaves) throw error;
      throw new HttpCancelledError(undefined, url);
    }
    onAccepted?.();
    throw new HttpCancelledError(undefined, url);
  };
  const stay = () => {
    off();
    onTheWay.delete(mine);
    NEXT_ACTS.forEach((act) => window.removeEventListener(act, stay, true));
  };

  /** The person agreed to leave by a `get`, but not by one that only loads a part again. */
  const isPart = !isSave && options.only !== undefined;
  const checkGet: Check = isPart ? checkReload(end, options.mayShow) : (coming) => coming;

  return {
    onStop: isPart || isSave ? (given: () => void) => void (stop = given) : undefined,
    options: {
      ...options,
      onFinish: () => {
        // With a full load the browser is still leaving, until the person goes on here.
        if (!leaves) stay();
        else NEXT_ACTS.forEach((act) => window.addEventListener(act, stay, true));
        onFinish?.();
      },
    },
    send: (start: (onVisit: OnVisit) => void) => {
      onTheWay.add(mine);
      try {
        sendWith(isSave ? checkSave : checkGet, (onVisit) =>
          start((visit) => {
            // The data of a `get` goes in the address, and only Inertia knows how.
            mine.address = withoutHash(visit.url.href);
            onVisit(visit);
          }),
        );
      } catch (error) {
        // It never went out, so nothing ends it.
        stay();
        throw error;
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
  const offStart = router.on("start", ({ detail: { visit } }) => {
    if (!loadsAgain(visit)) visits.set(withoutHash(visit.url.href), visit.method);
  });
  const offFinish = router.on("finish", ({ detail: { visit } }) => {
    if (!loadsAgain(visit)) visits.delete(withoutHash(visit.url.href));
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
  arrived(listener) {
    arriving.add(listener);
    return () => void arriving.delete(listener);
  },
  sentAway(listener) {
    sentAway.add(listener);
    return () => void sentAway.delete(listener);
  },
  start: (listener) => router.on("start", () => void listener({})),
  finish: (listener) =>
    router.on("finish", ({ detail: { visit } }) => {
      const stopped = visit.interrupted || staying ? "interrupted" : "failed";
      const outcome = visit.completed ? "completed" : stopped;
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
    router.on("networkError", ({ detail: { error } }) => {
      listener({ error });
      // Somebody knows, so Inertia does not also throw it where nobody can catch it.
      // An error of the code is still thrown. So is one while a page is loaded before
      // it is asked for: without it, a link to that page would wait forever.
      return error instanceof HttpNetworkError && prefetching.size === 0 ? false : undefined;
    }),
};

export const inertiaTransport: Transport = {
  visit: (url, options = {}) => {
    if (visitElsewhere(url, options)) return;
    const mine = follow(url, options);
    begin(
      mine.options,
      () =>
        mine.send(
          (onVisit) => void router.visit(url, toInertia(mine.options, onVisit, mine.onStop)),
        ),
      () => inertiaTransport.visit(url, options),
    );
  },
  reload: (options = {}) => {
    let stop: (() => void) | undefined;
    begin(
      options,
      () =>
        sendWith(
          checkReload(() => stop?.(), options.mayShow),
          (onVisit) => void router.reload(toInertia(options, onVisit, (given) => (stop = given))),
        ),
      () => inertiaTransport.reload(options),
      true,
    );
  },
  on: (event, listener) => subscribe[event](listener),
  prefetch: (url) => {
    if (new URL(url, window.location.href).origin === window.location.origin) router.prefetch(url);
  },
  remember: (key, value) => router.remember(value, key),
  restore: (key) => router.restore(key),
};
