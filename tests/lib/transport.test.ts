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
    expect(reload.mock.calls[2]?.[0]?.signal?.aborted).toBe(true);

    stop();
    vi.advanceTimersByTime(5000);
    expect(reload).toHaveBeenCalledTimes(4);
  });

  it("sends one in ten while the tab is hidden, and all again after", () => {
    hidden = true;
    router.poll(1000);
    vi.advanceTimersByTime(20_000);
    expect(reload).toHaveBeenCalledTimes(2);
    hidden = false;
    vi.advanceTimersByTime(3000);
    expect(reload).toHaveBeenCalledTimes(5);
  });

  it("does not slow down when it was told not to", () => {
    hidden = true;
    router.poll(1000, {}, { keepAlive: true });
    vi.advanceTimersByTime(5000);
    expect(reload).toHaveBeenCalledTimes(5);
  });
});
