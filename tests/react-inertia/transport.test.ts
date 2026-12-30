/** The connector over the real router of Inertia, with no server behind it. */
import { http, HttpCancelledError, HttpResponseError, router } from "@inertiajs/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { inertiaTransport, mayLeave } from "../../packages/react-inertia/src/transport";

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

describe("the answer to a save that is another page", () => {
  const answerOf = (url: string, errors = {}) => ({
    status: 200,
    headers: { "x-inertia": "true" },
    data: JSON.stringify({ component: "Page", url, props: { errors } }),
  });
  const arrive = (url: string, errors?: object) => http.processResponse(answerOf(url, errors));
  let asked: { url: string; go: () => void; stay: () => void }[];
  const holds = () =>
    listen("arrived", (detail) => {
      asked.push(detail);
      return false;
    });
  const sent = (method: "get" | "post", onAccepted = vi.fn()) => {
    vi.spyOn(router, "visit").mockImplementation(() => {});
    inertiaTransport.visit("/save", { method, onAccepted });
    return onAccepted;
  };
  beforeEach(() => {
    asked = [];
  });

  it("waits for who holds it, and goes on", async () => {
    holds();
    const onAccepted = sent("post");
    let done = false;
    const answer = arrive("/next").then((given) => {
      done = true;
      return given;
    });
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    expect([asked[0]!.url, done]).toEqual([new URL("/next", window.location.href).href, false]);
    asked[0]!.go();
    expect(await answer).toMatchObject({ status: 200 });
    expect(onAccepted).not.toHaveBeenCalled();
  });

  it("ends there when the person stays, with the save taken", async () => {
    holds();
    const onAccepted = sent("post");
    const answer = arrive("/next");
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    asked[0]!.stay();
    await expect(answer).rejects.toBeInstanceOf(HttpCancelledError);
    expect(onAccepted).toHaveBeenCalledTimes(1);
  });

  it("asks nothing of a refusal, of the same page, of a get, nor when nobody holds it", async () => {
    sent("post");
    await arrive("/next");
    holds();
    await arrive("/next", { title: "no" });
    await arrive(window.location.pathname);
    expect(asked).toEqual([]);
  });

  it("asks nothing of a get", async () => {
    holds();
    sent("get");
    await arrive("/next");
    expect(asked).toEqual([]);
  });

  it("does not take for it a page that was loaded before somebody asked for it", async () => {
    holds();
    const early = { method: "get" as const, url: "/early", headers: { Purpose: "prefetch" } };
    await http.processRequest(early);
    await http.processRequest(early);
    // One came before the save, and one after it.
    await arrive("/early");
    sent("post");
    await arrive("/early");
    expect(asked).toEqual([]);
    const answer = arrive("/early");
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    asked[0]!.go();
    await answer;
  });
});

describe("the Inertia connector", () => {
  it("passes a visit on, with no data when there is none", () => {
    const visit = vi.spyOn(router, "visit").mockImplementation(() => {});
    const reload = vi.spyOn(router, "reload").mockImplementation(() => {});
    inertiaTransport.visit("/x", { method: "post", data: { a: 1 }, preserveState: true });
    inertiaTransport.visit("/y", { method: "delete", data: undefined });
    inertiaTransport.reload({ only: ["part"] });
    const onFinish = expect.any(Function);
    expect(visit.mock.calls).toEqual([
      ["/x", { method: "post", data: { a: 1 }, preserveState: true, onFinish }],
      ["/y", { method: "delete", onFinish }],
    ]);
    expect(reload).toHaveBeenCalledWith({ only: ["part"] });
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

    it("tells the save that the server took, and nobody else", async () => {
      const outdated = vi.fn(() => false);
      listen("outdated", outdated);
      const [onAccepted, other, onFinish] = [vi.fn(), vi.fn(), vi.fn()];
      send("/other", { onAccepted: other });
      const { onFinish: ends, ...passed } = send("/save", { onAccepted, onFinish });
      expect(passed).toEqual({ method: "post" });

      const place = { "x-inertia-location": "https://pay.example/" };
      await answer("/save", place);
      await answer("/save", { ...place, "x-middag-accepted": "0" });
      await answer("/save", { "x-middag-accepted": "1" });
      expect(onAccepted).not.toHaveBeenCalled();
      await answer("/save", { ...place, "x-middag-accepted": "1" });
      expect(onAccepted).toHaveBeenCalledTimes(1);
      // The same address, and still not another version.
      expect(
        await answer("/save", { "x-inertia-location": here(), "x-middag-accepted": "1" }),
      ).toBe(false);
      expect([outdated.mock.calls.length, onAccepted.mock.calls.length]).toEqual([0, 2]);

      ends?.({} as never);
      expect(onFinish).toHaveBeenCalledTimes(1);
      fireAct();
      await answer("/save", { ...place, "x-middag-accepted": "1" });
      expect(onAccepted).toHaveBeenCalledTimes(2);
      expect(other).not.toHaveBeenCalled();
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
      vi.spyOn(router, "visit").mockImplementation(() => {
        fire("before", { visit: { ...post("/list?q=ana").visit, method: "get" } });
      });
      inertiaTransport.visit("/list", { data: { q: "ana" } });
      const old = { "x-inertia-location": here() };
      expect(await answer("/list?q=ana", old)).toBe(false);
      expect(await answer("/list", old)).toBe(true);
    });

    it("never says it of a page that was only opened", async () => {
      const onAccepted = vi.fn();
      send("/page", { method: "get", onAccepted });
      const place = { "x-inertia-location": "https://pay.example/", "x-middag-accepted": "1" };
      await answer("/page", place);
      expect(onAccepted).not.toHaveBeenCalled();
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
