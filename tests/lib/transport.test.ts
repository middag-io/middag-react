import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { router, setTransport, type VisitOptions } from "@/lib/transport";

const visit = vi.fn();
const reload = vi.fn<(options?: VisitOptions) => void>();
const on = vi.fn(() => () => {});

beforeEach(() => {
  vi.clearAllMocks();
  setTransport({ visit, reload, on });
});

describe("router", () => {
  it("keeps the page mounted on what saves, unless the caller says otherwise", () => {
    const data = { a: 1 };
    router.post("/x", data);
    router.put("/x", data);
    router.patch("/x", data, { only: ["part"] });
    router.delete("/x");
    router.post("/x", data, { preserveState: false });
    router.get("/x", data);
    expect(visit.mock.calls).toEqual([
      ["/x", { preserveState: true, method: "post", data }],
      ["/x", { preserveState: true, method: "put", data }],
      ["/x", { preserveState: true, method: "patch", data, only: ["part"] }],
      ["/x", { preserveState: true, method: "delete" }],
      ["/x", { preserveState: false, method: "post", data }],
      ["/x", { method: "get", data }],
    ]);
  });

  it("sends nothing to another site, and says so", () => {
    const onFinish = vi.fn();
    const other = "https://other.example/x?secret=1";
    for (const send of [
      () => router.post(other, { a: 1 }, { onFinish }),
      () => router.put(other, { a: 1 }, { onFinish }),
      () => router.patch(other, { a: 1 }, { onFinish }),
      () => router.delete(other, { onFinish }),
      () => router.visit("javascript:alert(1)", { onFinish }),
      () => router.visit("https://", { onFinish }),
    ]) {
      expect(send).toThrow(/not of this site/);
    }
    expect(() => router.delete(other)).toThrow(/https:\/\/other\.example\. /);
    expect(onFinish).toHaveBeenCalledTimes(6);
    expect(visit).not.toHaveBeenCalled();
  });

  it("knows its own site in every form of the address", () => {
    for (const own of ["/x", "?a=1", "x", window.location.origin + "/x"]) router.visit(own);
    expect(visit).toHaveBeenCalledTimes(4);
  });

  it("says what to call when there is no transport", () => {
    setTransport(null);
    expect(() => router.visit("/x")).toThrow(/connect\(\)/);
  });
});

describe("router.poll", () => {
  let hidden = false;

  beforeEach(() => {
    vi.useFakeTimers();
    hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("stops a request that did not end, and none that did", () => {
    const { stop } = router.poll(1000, { only: ["contract"] });
    vi.advanceTimersByTime(1000);
    const first = reload.mock.calls[0]?.[0];
    expect(first).toMatchObject({ only: ["contract"], preserveErrors: true });
    first?.onFinish?.();

    vi.advanceTimersByTime(1000);
    const second = reload.mock.calls[1]?.[0];
    expect(first?.signal?.aborted).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(second?.signal?.aborted).toBe(true);
    // The end of the one that was stopped says nothing of the one that runs.
    second?.onFinish?.();
    vi.advanceTimersByTime(1000);
    expect(reload).toHaveBeenCalledTimes(3);
    expect(reload.mock.calls[2]?.[0]?.signal?.aborted).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(reload.mock.calls[2]?.[0]?.signal?.aborted).toBe(true);
    expect(reload).toHaveBeenCalledTimes(4);

    // Nor does one that runs outlive the page that asked for it.
    expect(reload.mock.calls[3]?.[0]?.signal?.aborted).toBe(false);
    stop();
    expect(reload.mock.calls[3]?.[0]?.signal?.aborted).toBe(true);
    vi.advanceTimersByTime(50_000);
    expect(reload).toHaveBeenCalledTimes(4);
  });

  /** A server that answers after this long, while nobody stops the request. */
  const answersAfter = (ms: number) => {
    const answered = vi.fn();
    reload.mockImplementation((options) => {
      const timer = setTimeout(() => {
        answered();
        options?.onFinish?.();
      }, ms);
      options?.signal?.addEventListener("abort", () => clearTimeout(timer));
    });
    return answered;
  };

  it.each([1500, 3500, 30_000])("gets the answers of a server that takes %i ms", (ms) => {
    const answered = answersAfter(ms);
    router.poll(1000);
    vi.advanceTimersByTime(10 * ms);
    expect(answered.mock.calls.length).toBeGreaterThanOrEqual(5);
    // Nor does it send more than the server can take.
    const stopped = reload.mock.calls.filter(([options]) => options?.signal?.aborted);
    expect(stopped.length).toBeLessThanOrEqual(5);
  });

  // Inertia says that a request ended at the moment it is stopped, and fetch says so later.
  it.each([
    ["at the stop", (end: () => void) => end()],
    ["after the stop", (end: () => void) => queueMicrotask(end)],
    ["never", () => {}],
  ])("doubles the time, up to a minute, when a stopped one ends %s", async (_when, tell) => {
    const sent: number[] = [];
    const start = Date.now();
    reload.mockImplementation((options) => {
      sent.push((Date.now() - start) / 1000);
      options?.signal?.addEventListener("abort", () => tell(() => options.onFinish?.()));
    });
    router.poll(5000);
    await vi.advanceTimersByTimeAsync(400_000);
    const given = sent.slice(1).map((at, index) => at - sent[index]!);
    expect(given.slice(0, 6)).toEqual([5, 10, 20, 40, 60, 60]);
    expect(new Set(given.slice(4))).toEqual(new Set([60]));
  });

  it("goes back to one interval as soon as the server is fast again", () => {
    reload.mockImplementation(() => {});
    router.poll(1000);
    vi.advanceTimersByTime(300_000);
    answersAfter(10);
    vi.advanceTimersByTime(120_000);
    // It hangs once more: the next one goes out after one interval, and not after a minute.
    reload.mockReset();
    vi.advanceTimersByTime(1000);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("sends no more to a slow server while the tab is hidden", () => {
    const answered = answersAfter(2500);
    hidden = true;
    router.poll(1000);
    vi.advanceTimersByTime(40_000);
    expect(reload).toHaveBeenCalledTimes(4);
    expect(answered).toHaveBeenCalledTimes(4);
  });

  it("never stops one before its own interval, also when that is longer than a minute", () => {
    const answered = answersAfter(80_000);
    router.poll(90_000);
    vi.advanceTimersByTime(900_000);
    expect(answered.mock.calls.length).toBeGreaterThanOrEqual(9);
  });

  it("sends one in ten while the tab is hidden, and all again after", () => {
    answersAfter(0);
    hidden = true;
    router.poll(1000);
    vi.advanceTimersByTime(20_000);
    expect(reload).toHaveBeenCalledTimes(2);
    hidden = false;
    vi.advanceTimersByTime(3000);
    expect(reload).toHaveBeenCalledTimes(5);
  });

  it("does not slow down when it was told not to", () => {
    answersAfter(0);
    hidden = true;
    router.poll(1000, {}, { keepAlive: true });
    vi.advanceTimersByTime(5000);
    expect(reload).toHaveBeenCalledTimes(5);
  });
});
