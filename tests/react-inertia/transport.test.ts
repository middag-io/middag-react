/** The connector over the real router of Inertia, with no server behind it. */
import { router } from "@inertiajs/core";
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
afterEach(() => offs.splice(0).forEach((off) => off()));

describe("the Inertia connector", () => {
  it("passes a visit on, with no data when there is none", () => {
    const visit = vi.spyOn(router, "visit").mockImplementation(() => {});
    const reload = vi.spyOn(router, "reload").mockImplementation(() => {});
    inertiaTransport.visit("/x", { method: "post", data: { a: 1 }, preserveState: true });
    inertiaTransport.visit("/y", { method: "delete", data: undefined });
    inertiaTransport.reload({ only: ["part"] });
    expect(visit.mock.calls).toEqual([
      ["/x", { method: "post", data: { a: 1 }, preserveState: true }],
      ["/y", { method: "delete" }],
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
    expect(visit).toHaveBeenCalledExactlyOnceWith("/x", expect.objectContaining(options));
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
