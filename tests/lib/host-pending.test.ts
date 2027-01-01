import { afterEach, describe, expect, it, vi } from "vitest";

import {
  beginPending,
  getHostPendingTracker,
  holdFetches,
  PENDING_FETCH_KEY,
  releaseFetches,
  setHostPendingTracker,
  trackedFetch,
} from "@/lib/host-pending";

/** A tracker that keeps its open entries the way Moodle's pending list does. */
function listTracker() {
  const open: string[] = [];
  const tracker = vi.fn((key: string) => {
    open.push(key);
    return vi.fn(() => {
      open.splice(open.indexOf(key), 1);
    });
  });
  return { open, tracker };
}

afterEach(() => {
  setHostPendingTracker(null);
  vi.unstubAllGlobals();
});

describe("host-pending", () => {
  it("is null until set, and can be cleared", () => {
    expect(getHostPendingTracker()).toBeNull();

    const { tracker } = listTracker();
    setHostPendingTracker(tracker);
    expect(getHostPendingTracker()).toBe(tracker);

    setHostPendingTracker(null);
    expect(getHostPendingTracker()).toBeNull();
  });

  it("beginPending is a no-op without a tracker", () => {
    expect(() => beginPending()()).not.toThrow();
  });

  it("beginPending reaches the host once, however often it is released", () => {
    const { open, tracker } = listTracker();
    setHostPendingTracker(tracker);

    const release = beginPending("custom/key");
    expect(open).toEqual(["custom/key"]);

    release();
    release();
    expect(open).toEqual([]);
    expect(tracker.mock.results[0].value).toHaveBeenCalledTimes(1);
  });

  it("a throwing tracker never breaks the caller", () => {
    setHostPendingTracker(() => {
      throw new Error("host broke");
    });

    expect(() => beginPending()()).not.toThrow();
  });

  it("a throwing release never breaks the caller", () => {
    setHostPendingTracker(() => () => {
      throw new Error("host broke");
    });

    expect(() => beginPending()()).not.toThrow();
  });

  it("trackedFetch keeps one entry open until the response arrives", async () => {
    const { open, tracker } = listTracker();
    setHostPendingTracker(tracker);
    let respond!: (response: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((r) => (respond = r))),
    );

    const request = trackedFetch("/items", { headers: { Accept: "application/json" } });
    expect(open).toEqual([PENDING_FETCH_KEY]);

    respond(new Response("[]"));
    await request;
    expect(open).toEqual([]);
    expect(fetch).toHaveBeenCalledWith("/items", {
      headers: { Accept: "application/json" },
      signal: expect.any(AbortSignal),
    });
  });

  it("trackedFetch closes the entry when the request fails", async () => {
    const { open, tracker } = listTracker();
    setHostPendingTracker(tracker);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));

    await expect(trackedFetch("/items")).rejects.toThrow("Failed to fetch");
    expect(open).toEqual([]);
  });

  describe("while the requests are held", () => {
    /** A `fetch` that ends only when it is aborted, or when the test answers. */
    const pending = () => {
      let respond!: (response: Response) => void;
      const fetch = vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((resolve, reject) => {
            respond = resolve;
            init?.signal?.addEventListener("abort", () => reject(init.signal!.reason as Error));
          }),
      );
      vi.stubGlobal("fetch", fetch);
      return { fetch, respond: (response: Response) => respond(response) };
    };
    const aborted = { name: "AbortError" };
    afterEach(releaseFetches);

    it("sends nothing, and sends again after it", async () => {
      const { open, tracker } = listTracker();
      setHostPendingTracker(tracker);
      const { fetch, respond } = pending();
      holdFetches();
      await expect(trackedFetch("/items")).rejects.toMatchObject(aborted);
      await expect(trackedFetch("/items", { method: "POST" })).rejects.toMatchObject(aborted);
      expect([fetch.mock.calls.length, open]).toEqual([0, []]);
      releaseFetches();
      const request = trackedFetch("/items");
      respond(new Response("[]"));
      expect((await request).ok).toBe(true);
    });

    it("drops a read that was on its way, and not another method", async () => {
      const read = pending();
      const reading = trackedFetch("/items");
      const write = pending();
      const writing = trackedFetch("/items", { method: "POST" });
      holdFetches();
      await expect(reading).rejects.toMatchObject(aborted);
      write.respond(new Response("[]"));
      expect((await writing).ok).toBe(true);
      expect(read.fetch).toHaveBeenCalledTimes(1);
    });

    it("keeps the signal of the caller", async () => {
      for (const given of [new AbortController(), new AbortController()]) {
        pending();
        const request = trackedFetch("/items", { signal: given.signal });
        given.abort(new Error("mine"));
        await expect(request).rejects.toThrow("mine");
      }
      pending();
      const request = trackedFetch("/items", { signal: new AbortController().signal });
      holdFetches();
      await expect(request).rejects.toMatchObject(aborted);
    });
  });
});
