/** The connector over the real router of Inertia, with no server behind it. */
import { http, HttpCancelledError, HttpResponseError, router } from "@inertiajs/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  inertiaTransport,
  mayLeave,
  watchReloads,
} from "../../packages/react-inertia/src/transport";

const offs: (() => void)[] = [];
const listen: typeof inertiaTransport.on = (event, listener) => {
  const off = inertiaTransport.on(event, listener);
  offs.push(off);
  return off;
};

const again = () => {};

/** @returns whether nobody stopped it */
const fire = (name: string, detail: object) =>
  document.dispatchEvent(new CustomEvent(`inertia:${name}`, { cancelable: true, detail }));

const at = (path: string) => new URL(path, window.location.href);

const visitOf = (more: object = {}) => ({
  visit: { url: new URL("http://x/y"), method: "get", only: [], except: [], ...more },
});

beforeEach(() => vi.restoreAllMocks());
afterEach(() => {
  offs.splice(0).forEach((off) => off());
  // The router of these tests never ends a visit by itself.
  const calls = vi.isMockFunction(router.visit) ? vi.mocked(router.visit).mock.calls : [];
  calls.forEach(([, options]) => options?.onFinish?.({} as never));
  window.dispatchEvent(new Event("pointerdown"));
});

/** Requests that wait for the test to answer them, as Inertia sends them. */
function requests() {
  type Config = Parameters<ReturnType<typeof http.getClient>["request"]>[0];
  type Answer = Awaited<ReturnType<ReturnType<typeof http.getClient>["request"]>>;
  const before = http.getClient();
  const sent: { url: string; answer: (given: Answer) => void; fail: (why: Error) => void }[] = [];
  http.setClient({
    request: ({ url }) =>
      new Promise((answer, fail) => {
        sent.push({ url, answer, fail });
      }),
  });
  offs.push(() => http.setClient(before));
  /** What Inertia got for each address. */
  const given = new Map<string, Promise<Answer>>();
  const send = (url: string, method: Config["method"], signal?: AbortSignal) => {
    const answer = http.getClient().request({ url, method, signal });
    answer.catch(() => {});
    given.set(url, answer);
  };
  const stop = new AbortController();
  const tell = (options: Parameters<typeof router.visit>[1], url: string, method = "get") =>
    void options?.onBefore?.(visitOf({ url: at(url), method }).visit as never);
  vi.spyOn(router, "visit").mockImplementation((url, options) => {
    tell(options, String(url), options?.method);
    send(String(url), options?.method ?? "get", stop.signal);
  });
  const reloadAt = (url: string) =>
    vi.spyOn(router, "reload").mockImplementation((options) => {
      tell(options, url);
      send(url, "get");
    });
  reloadAt("/part");
  const of = (url: string) => sent.filter((one) => one.url === url).at(-1)!;
  return { given: (url: string) => given.get(url)!, of, reloadAt, send, stop };
}

describe("the answer to a save that is another page", () => {
  const answerOf = (url: string, errors = {}) => ({
    status: 200,
    headers: { "x-inertia": "true" },
    data: JSON.stringify({ component: "Page", url, props: { errors } }),
  });
  const accepted = (place = "https://pay.example/") => {
    const headers = { "x-inertia-location": place, "x-middag-accepted": "1" };
    return new HttpResponseError("", { status: 409, data: "", headers }, "/save");
  };
  let asked: { url: string; go: () => void; stay: () => void }[];
  let sent: ReturnType<typeof requests>;
  const holds = () =>
    listen("arrived", (detail) => {
      asked.push(detail);
      return false;
    });
  const send = (method: "get" | "post" = "post") => {
    const onAccepted = vi.fn();
    inertiaTransport.visit("/save", { method, onAccepted });
    return onAccepted;
  };
  const isAsked = () => vi.waitFor(() => expect(asked).toHaveLength(1));
  beforeEach(() => {
    asked = [];
    sent = requests();
  });

  it("waits for who holds it, and goes on", async () => {
    holds();
    const onAccepted = send();
    let done = false;
    const answer = sent.given("/save").finally(() => (done = true));
    sent.of("/save").answer(answerOf("/next"));
    await isAsked();
    expect([asked[0]!.url, done]).toEqual([new URL("/next", window.location.href).href, false]);
    asked[0]!.go();
    expect(await answer).toMatchObject({ status: 200 });
    expect(onAccepted).not.toHaveBeenCalled();
  });

  it("ends there when the person stays, with the save taken", async () => {
    holds();
    const onAccepted = send();
    sent.of("/save").answer(answerOf("/next"));
    await isAsked();
    asked[0]!.stay();
    await expect(sent.given("/save")).rejects.toBeInstanceOf(HttpCancelledError);
    expect(onAccepted).toHaveBeenCalledTimes(1);
  });

  it.each(["a page", "a full load"])(
    "does not open %s after the person went elsewhere with the question open",
    async (kind) => {
      holds();
      const onAccepted = send();
      if (kind === "a page") sent.of("/save").answer(answerOf("/next"));
      else sent.of("/save").fail(accepted());
      await isAsked();
      sent.stop.abort();
      asked[0]!.go();
      await expect(sent.given("/save")).rejects.toBeInstanceOf(HttpCancelledError);
      expect(onAccepted).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["a refusal", answerOf("/next", { title: "no" })],
    ["the same page", answerOf(window.location.pathname)],
    ["what is no page", { ...answerOf("/next"), headers: {} }],
  ])("asks nothing of %s", async (_what, answer) => {
    holds();
    send();
    sent.of("/save").answer(answer);
    expect(await sent.given("/save")).toBe(answer);
    expect(asked).toEqual([]);
  });

  it("asks nothing of a get, nor when nobody holds it", async () => {
    send();
    sent.of("/save").answer(answerOf("/next"));
    await sent.given("/save");
    holds();
    send("get");
    sent.of("/save").answer(answerOf("/next"));
    await sent.given("/save");
    expect(asked).toEqual([]);
  });

  it("gives the client of Inertia back as it was", () => {
    const client = http.getClient();
    send();
    inertiaTransport.reload();
    expect(http.getClient()).toBe(client);
  });

  it("does not take another answer for the one of the save, nor opens its page", async () => {
    holds();
    inertiaTransport.reload({ only: ["part"] });
    const onAccepted = send();
    // One was sent before the save, and one after it.
    sent.of("/part").answer(answerOf("/login"));
    await expect(sent.given("/part")).rejects.toBeInstanceOf(HttpCancelledError);
    inertiaTransport.reload({ only: ["part"] });
    sent.of("/part").answer(answerOf("/login", { title: "no" }));
    await expect(sent.given("/part")).rejects.toBeInstanceOf(HttpCancelledError);
    // The part itself is still welcome, and so is a page that is loaded ahead.
    inertiaTransport.reload({ only: ["part"] });
    sent.of("/part").answer(answerOf(window.location.pathname));
    expect(await sent.given("/part")).toMatchObject({ status: 200 });
    await http.processResponse(answerOf("/early"));
    expect(asked).toEqual([]);
    expect(onAccepted).not.toHaveBeenCalled();

    const refusal = answerOf(window.location.pathname, { title: "no" });
    sent.of("/save").answer(refusal);
    expect(await sent.given("/save")).toBe(refusal);
    expect([asked.length, onAccepted.mock.calls.length]).toEqual([0, 0]);
  });

  it("does not take for it a part that loads in the same turn as the save", async () => {
    holds();
    const visit = vi.mocked(router.visit).getMockImplementation()!;
    vi.mocked(router.visit).mockImplementationOnce((url, options) => {
      router.reload();
      visit(url, options);
    });
    const onAccepted = send();
    sent.of("/part").answer(answerOf("/login"));
    await sent.given("/part");
    expect([asked.length, onAccepted.mock.calls.length]).toEqual([0, 0]);
  });

  it("lets a part open another page when no save is on its way", async () => {
    const onFinish = vi.fn();
    inertiaTransport.visit("/save", { method: "post", onFinish });
    vi.mocked(router.visit).mock.lastCall![1]!.onFinish!({} as never);
    inertiaTransport.reload({ only: ["part"] });
    sent.of("/part").answer(answerOf("/login"));
    expect(await sent.given("/part")).toMatchObject({ status: 200 });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it("tells the save that the server took when the browser opens the page, and nobody else", async () => {
    const other = vi.fn();
    inertiaTransport.visit("/other", { method: "post", onAccepted: other });
    const onAccepted = send();
    const failure = accepted();
    sent.of("/save").fail(failure);
    await expect(sent.given("/save")).rejects.toBe(failure);
    expect([onAccepted.mock.calls.length, other.mock.calls.length]).toEqual([1, 0]);

    holds();
    const stayed = send();
    sent.of("/save").fail(accepted());
    await isAsked();
    asked[0]!.stay();
    await expect(sent.given("/save")).rejects.toBeInstanceOf(HttpCancelledError);
    expect(stayed).toHaveBeenCalledTimes(1);
  });

  it("says nothing was taken when the server did not say it, nor of a get", async () => {
    const failure = (headers: Record<string, string>) =>
      new HttpResponseError("", { status: 409, data: "", headers }, "/save");
    const place = { "x-inertia-location": "https://pay.example/" };
    for (const [method, why] of [
      ["post", failure(place)],
      ["post", failure({ ...place, "x-middag-accepted": "0" })],
      ["post", failure({ "x-middag-accepted": "1" })],
      ["get", accepted()],
    ] as const) {
      const onAccepted = send(method);
      sent.of("/save").fail(why);
      await expect(sent.given("/save")).rejects.toBe(why);
      expect(onAccepted).not.toHaveBeenCalled();
    }
  });
});

describe("what loads again and is answered with another page", () => {
  const pageAt = (url: string) => ({
    status: 200,
    headers: { "x-inertia": "true" },
    data: JSON.stringify({ component: "Page", url, props: {} }),
  });
  const loadAt = (place: string) =>
    new HttpResponseError("", { status: 409, data: "", headers: { "x-inertia-location": place } });
  let sent: ReturnType<typeof requests>;
  let places: string[];
  const hold = () =>
    listen("sentAway", ({ url }) => {
      places.push(url);
      return false;
    });
  const stop = vi.fn();
  beforeEach(() => {
    sent = requests();
    places = [];
    stop.mockClear();
    const reload = vi.mocked(router.reload).getMockImplementation()!;
    vi.mocked(router.reload).mockImplementation((options) => {
      options?.onCancelToken?.({ cancel: stop });
      reload(options);
    });
  });

  it.each(["a page", "a full load"])("stays when somebody holds %s", async (kind) => {
    hold();
    inertiaTransport.reload({ only: ["part"] });
    if (kind === "a page") sent.of("/part").answer(pageAt("/login"));
    else sent.of("/part").fail(loadAt("/login"));
    await expect(sent.given("/part")).rejects.toBeInstanceOf(HttpCancelledError);
    expect(places).toEqual([new URL("/login", window.location.href).href]);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("goes when nobody holds it, or when who listens does not mind", async () => {
    listen("sentAway", () => undefined);
    const failure = loadAt("/login");
    inertiaTransport.reload();
    sent.of("/part").fail(failure);
    await expect(sent.given("/part")).rejects.toBe(failure);
    inertiaTransport.reload();
    sent.of("/part").answer(pageAt("/login"));
    expect(await sent.given("/part")).toMatchObject({ status: 200 });
    expect(stop).not.toHaveBeenCalled();
  });

  it("is not another page when only the spelling of the address differs", async () => {
    hold();
    sent.reloadAt("/list?b=x%20y&a=[1]");
    inertiaTransport.reload();
    sent.of("/list?b=x%20y&a=[1]").answer(pageAt("/list?a=%5B1%5D&b=x+y"));
    expect(await sent.given("/list?b=x%20y&a=[1]")).toMatchObject({ status: 200 });
    expect(places).toEqual([]);
  });

  it("leaves another version of this page to who listens to it", async () => {
    hold();
    const old = loadAt(window.location.href);
    inertiaTransport.reload();
    sent.of("/part").fail(old);
    await expect(sent.given("/part")).rejects.toBe(old);
    expect(places).toEqual([]);
  });

  it("covers what Inertia loads by itself, and neither a prefetch nor a visit", async () => {
    hold();
    const off = watchReloads();
    const client = http.getClient();
    const begins = (more: object) => {
      fire("before", visitOf({ url: at("/part"), ...more }));
      sent.send("/part", "get");
    };
    begins({ async: true, only: ["late"] });
    sent.of("/part").answer(pageAt("/login"));
    await expect(sent.given("/part")).rejects.toBeInstanceOf(HttpCancelledError);
    expect(http.getClient()).toBe(client);
    for (const more of [{ prefetch: true, async: true }, {}, { async: true, method: "post" }]) {
      begins(more);
      sent.of("/part").answer(pageAt("/login"));
      expect(await sent.given("/part")).toMatchObject({ status: 200 });
    }
    off();
    begins({ async: true });
    sent.of("/part").answer(pageAt("/login"));
    expect(await sent.given("/part")).toMatchObject({ status: 200 });
    expect(places).toHaveLength(1);
  });

  it.each([
    ["two of Inertia", ["inertia", "inertia"]],
    ["one of the connector and one of Inertia", ["connector", "inertia"]],
    ["one of Inertia and one of the connector", ["inertia", "connector"]],
    ["three of Inertia", ["inertia", "inertia", "inertia"]],
  ])("gives the client back after %s that begin in the same turn", async (_what, who) => {
    hold();
    const off = watchReloads();
    const client = http.getClient();
    for (const one of who) {
      if (one === "connector") inertiaTransport.reload({ only: ["part"] });
      else {
        fire("before", visitOf({ url: at("/late"), async: true, only: ["late"] }));
        sent.send("/late", "get");
      }
    }
    // Each one has its own check, and a link that Inertia opens then has none.
    fire("before", visitOf({ url: at("/next") }));
    sent.send("/next", "get");
    sent.of("/next").answer(pageAt("/elsewhere"));
    expect(await sent.given("/next")).toMatchObject({ status: 200 });
    sent.of("/late").answer(pageAt("/login"));
    await expect(sent.given("/late")).rejects.toBeInstanceOf(HttpCancelledError);
    expect(http.getClient()).toBe(client);
    off();
  });

  it("has no check for a save at the address of a reload that somebody stopped in the same turn", async () => {
    hold();
    const off = watchReloads();
    // It was told, and never sent.
    fire("before", visitOf({ url: at("/here"), async: true, only: ["late"] }));
    fire("before", visitOf({ url: at("/here"), method: "post" }));
    sent.send("/here", "post");
    sent.of("/here").answer(pageAt("/saved"));
    expect(await sent.given("/here")).toMatchObject({ status: 200 });
    off();
  });

  it("leaves out what makes a visit of Inertia instant", () => {
    const visit = vi.spyOn(router, "visit").mockImplementation(() => {});
    inertiaTransport.visit("/x", { method: "post", component: "Page", pageProps: {} } as never);
    const keys = ["method", "onFinish", "onBefore", "onCancelToken"];
    expect(Object.keys(visit.mock.lastCall![1]!)).toEqual(keys);
  });
});

describe("the Inertia connector", () => {
  it("passes a visit on, with no data when there is none", () => {
    const visit = vi.spyOn(router, "visit").mockImplementation(() => {});
    const reload = vi.spyOn(router, "reload").mockImplementation(() => {});
    inertiaTransport.visit("/x", { method: "post", data: { a: 1 }, preserveState: true });
    inertiaTransport.visit("/y", { method: "delete", data: undefined });
    inertiaTransport.reload({ only: ["part"] });
    const [onBefore, onCancelToken] = [expect.any(Function), expect.any(Function)];
    const more = { onBefore, onCancelToken, onFinish: expect.any(Function) };
    expect(visit.mock.calls).toEqual([
      ["/x", { method: "post", data: { a: 1 }, preserveState: true, ...more }],
      ["/y", { method: "delete", ...more }],
    ]);
    expect(reload).toHaveBeenCalledWith({ only: ["part"], onBefore, onCancelToken });
  });

  it("stops a visit with the signal, also one that was aborted before", () => {
    const visit = vi.spyOn(router, "visit").mockImplementation(() => {});
    const tokenOf = (call: number) => visit.mock.calls[call]?.[1]?.onCancelToken;
    const later = new AbortController();
    inertiaTransport.visit("/x", { signal: later.signal });
    const cancel = vi.fn();
    tokenOf(0)?.({ cancel });
    expect(cancel).not.toHaveBeenCalled();
    later.abort();
    expect(cancel).toHaveBeenCalledTimes(1);

    inertiaTransport.visit("/x", { signal: AbortSignal.abort() });
    const early = vi.fn();
    tokenOf(1)?.({ cancel: early });
    expect(early).toHaveBeenCalledTimes(1);
  });

  it("asks before a visit and before the back button, and not before a prefetch", () => {
    const listener = vi.fn(() => false);
    const off = listen("before", listener);

    expect(fire("before", visitOf())).toBe(false);
    expect(fire("before", visitOf({ prefetch: true }))).toBe(true);
    expect(fire("before", visitOf({ only: ["part"], method: "post" }))).toBe(false);
    expect(mayLeave("http://x/back", again)).toBe(false);
    expect(listener.mock.calls).toEqual([
      [{ url: "http://x/y", method: "get", partial: false, again: expect.any(Function) }],
      [{ url: "http://x/y", method: "post", partial: true, again: expect.any(Function) }],
      [{ url: "http://x/back", method: "get", partial: false, again: expect.any(Function) }],
    ]);

    off();
    expect(fire("before", visitOf())).toBe(true);
    expect(mayLeave("http://x/back", again)).toBe(true);
  });

  it("ends a visit that was stopped, and starts the same one again", () => {
    const ends: string[] = [];
    const options = {
      method: "post" as const,
      data: { a: 1 },
      onCancel: () => ends.push("cancel"),
      onFinish: () => ends.push("finish"),
    };
    let repeat = again;
    const off = listen("before", (detail) => {
      repeat = detail.again;
      return false;
    });
    inertiaTransport.visit("/x", options);
    expect(ends).toEqual(["cancel", "finish"]);

    off();
    const visit = vi.spyOn(router, "visit").mockImplementation(() => {});
    repeat();
    expect(visit).toHaveBeenCalledExactlyOnceWith(
      "/x",
      expect.objectContaining({ method: "post", data: { a: 1 } }),
    );
    expect(ends).toHaveLength(2);
  });

  it("says that the page stays when all of it loads again", () => {
    const seen: boolean[] = [];
    listen("before", ({ partial }) => {
      seen.push(partial);
      return false;
    });
    inertiaTransport.reload();
    inertiaTransport.visit(window.location.href);
    expect(seen).toEqual([true, false]);
  });

  it("asks every listener of the back button, whatever the first one says", () => {
    const answers = [vi.fn(() => undefined), vi.fn(() => true), vi.fn(() => false)];
    answers.forEach((listener) => listen("before", listener));
    expect(mayLeave("/", again)).toBe(false);
    answers.forEach((listener) => expect(listener).toHaveBeenCalledTimes(1));
  });

  it("tells how each visit ended", () => {
    const finish = vi.fn();
    listen("finish", finish);
    fire("finish", visitOf({ completed: true }));
    fire("finish", visitOf({ interrupted: true }));
    fire("finish", visitOf({ cancelled: true }));
    expect(finish.mock.calls.map(([detail]) => detail.outcome)).toEqual([
      "completed",
      "interrupted",
      "failed",
    ]);
  });

  it("tells the start, the new page and the two failures", () => {
    const [start, navigate, http, network] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    listen("start", start);
    listen("navigate", navigate);
    listen("httpException", http);
    listen("networkError", network);
    const error = new Error("lost");
    fire("start", visitOf());
    fire("navigate", { page: {} });
    fire("httpException", { response: { status: 502 } });
    // Not stopped: Inertia still shows the answer of the server that broke.
    expect(fire("networkError", { error })).toBe(true);
    expect(start).toHaveBeenCalledWith({});
    expect(navigate).toHaveBeenCalledWith({});
    expect(http).toHaveBeenCalledWith({ status: 502 });
    expect(network).toHaveBeenCalledWith({ error });
  });

  describe("when the answer is a full load", () => {
    const here = () => window.location.href.split("#")[0]!;
    const send = (url: string, options: object = {}) => {
      vi.spyOn(router, "visit").mockImplementation(() => {});
      inertiaTransport.visit(url, { method: "post", ...options });
      return vi.mocked(router.visit).mock.lastCall![1]!;
    };
    /** @returns whether somebody kept the page */
    const answer = async (url: string, headers: Record<string, string>, status = 409) => {
      try {
        const response = { status, data: "", headers };
        await http.processError(new HttpResponseError("", response, new URL(url, here()).href));
        return false;
      } catch (error) {
        expect(error).toBeInstanceOf(HttpCancelledError);
        return true;
      }
    };
    const fireAct = () => window.dispatchEvent(new Event("pointerdown"));
    const post = (url: string) => ({
      visit: { url: new URL(url, here()), method: "post", async: false, only: [], except: [] },
    });

    it("tells of another version only for the address of this page", async () => {
      const outdated = vi.fn(() => false);
      listen("outdated", outdated);
      expect(await answer("/part", { "x-inertia-location": `${here()}?other` })).toBe(false);
      expect(await answer("/part", { "x-inertia-location": "https://other.example/" })).toBe(false);
      expect(await answer("/part", {})).toBe(false);
      expect(await answer("/part", { "x-inertia-location": here() }, 500)).toBe(false);
      expect(outdated).not.toHaveBeenCalled();

      expect(await answer("/part", { "x-inertia-location": `${here()}#part` })).toBe(true);
      expect(outdated).toHaveBeenCalledExactlyOnceWith({ method: "get", partial: true });
    });

    it("says what was being sent, and forgets it when it ends", async () => {
      const methods: string[] = [];
      listen("outdated", ({ method, partial }) => {
        methods.push(partial ? `part ${method}` : method);
        return false;
      });
      const old = { "x-inertia-location": here() };
      const part = { visit: { ...post("/part").visit, method: "get", async: true } };
      fire("start", post("/save"));
      fire("start", part);
      await answer("/save", old);
      await answer("/part", old);
      fire("finish", post("/save"));
      await answer("/save", old);
      expect(methods).toEqual(["post", "part get", "part get"]);
    });

    it("does not take the answer to a save for another version", async () => {
      const outdated = vi.fn(() => false);
      listen("outdated", outdated);
      const onFinish = vi.fn();
      const { onFinish: ends, ...passed } = send("/save", { onFinish });
      const fn = expect.any(Function);
      expect(passed).toEqual({ method: "post", onBefore: fn, onCancelToken: fn });
      // The same address, and still not another version.
      const taken = { "x-inertia-location": here(), "x-middag-accepted": "1" };
      expect(await answer("/save", taken)).toBe(false);
      expect(outdated).not.toHaveBeenCalled();
      ends?.({} as never);
      expect(onFinish).toHaveBeenCalledTimes(1);
    });

    it("does not load this page again in the place of the one that is coming", async () => {
      const old = { "x-inertia-location": here() };
      const outdated = vi.fn();
      listen("outdated", outdated);
      const { onFinish: ends } = send("/pay");
      expect(await answer("/part", old)).toBe(true);
      // Nor is there a notice about the page that is going away.
      expect(outdated).not.toHaveBeenCalled();
      expect(await answer("/pay", { "x-inertia-location": "https://pay.example/" })).toBe(false);
      ends?.({} as never);
      expect(await answer("/part", old)).toBe(true);
      // The browser did not leave, and the person goes on.
      fireAct();
      expect(await answer("/part", old)).toBe(false);

      const { onFinish: stops } = send("/other", { method: "get" });
      expect(await answer("/other", old)).toBe(false);
      fireAct();
      stops?.({} as never);
      fireAct();
      const { onFinish: fails } = send("/other", { method: "get" });
      fails?.({} as never);
      expect(await answer("/part", old)).toBe(false);
    });

    it("lets a late answer that goes to another place through, as the login", async () => {
      send("/other", { method: "get" });
      expect(await answer("/part", { "x-inertia-location": `${here()}login` })).toBe(false);
      expect(await answer("/part", { "x-inertia-location": "https://login.example/" })).toBe(false);
      expect(await answer("/part", { "x-inertia-location": here() })).toBe(true);
    });

    it("knows its own answer when the data went in the address", async () => {
      vi.spyOn(router, "visit").mockImplementation((_url, options) => {
        options?.onBefore?.({ ...post("/list?q=ana").visit, method: "get" } as never);
      });
      inertiaTransport.visit("/list", { data: { q: "ana" } });
      const old = { "x-inertia-location": here() };
      expect(await answer("/list?q=ana", old)).toBe(false);
      expect(await answer("/list", old)).toBe(true);
    });
  });

  it("keeps values and loads pages ahead with the router", () => {
    const remember = vi.spyOn(router, "remember").mockImplementation(() => {});
    const restore = vi.spyOn(router, "restore").mockReturnValue("kept");
    const prefetch = vi.spyOn(router, "prefetch").mockImplementation(() => {});
    inertiaTransport.remember?.("k", "v");
    inertiaTransport.prefetch?.("/x");
    expect(remember).toHaveBeenCalledWith("v", "k");
    expect(inertiaTransport.restore?.("k")).toBe("kept");
    expect(restore).toHaveBeenCalledWith("k");
    expect(prefetch).toHaveBeenCalledWith("/x");
  });
});
