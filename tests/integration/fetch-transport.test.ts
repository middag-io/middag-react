/** The connector of the example, with no server: what a copy of it must not lose. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createFetchTransport } from "../../examples/fetch-transport/transport";

const assign = vi.fn();
const realLocation = window.location;

/** Sends a visit whose answer is a full load. */
async function answered(headers: Record<string, string>, method: "get" | "post" = "post") {
  vi.stubGlobal("fetch", () => Promise.resolve(new Response("", { status: 409, headers })));
  const { transport } = createFetchTransport({ props: {}, url: "/" });
  const onAccepted = vi.fn();
  await new Promise<void>((onFinish) => transport.visit("/save", { method, onAccepted, onFinish }));
  return { accepted: onAccepted.mock.calls.length, opened: assign.mock.calls.flat() };
}

beforeEach(() => {
  assign.mockClear();
  const { href, origin, pathname, search } = realLocation;
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { href, origin, pathname, search, assign },
  });
});
afterEach(() => {
  Object.defineProperty(window, "location", { configurable: true, value: realLocation });
  vi.unstubAllGlobals();
});

describe("the connector of the example, when the answer is a full load", () => {
  const PLACE = "https://pay.example/";

  it("opens the page, and tells the save that it was taken", async () => {
    expect(await answered({ "X-Full-Load": PLACE, "X-Accepted": "1" })).toEqual({
      accepted: 1,
      opened: [PLACE],
    });
  });

  it.each([[{}], [{ "X-Accepted": "0" }], [{ "X-Accepted": "true" }]])(
    "does not say that it was taken with %j",
    async (more) => {
      const said = await answered({ "X-Full-Load": PLACE, ...more } as Record<string, string>);
      expect(said).toEqual({ accepted: 0, opened: [PLACE] });
    },
  );

  it("does not say it of a page that was only opened", async () => {
    const said = await answered({ "X-Full-Load": PLACE, "X-Accepted": "1" }, "get");
    expect(said).toEqual({ accepted: 0, opened: [PLACE] });
  });

  it.each([["javascript:alert(1)"], [" JavaScript:alert(1)"], ["data:text/html,x"]])(
    "never opens %s",
    async (place) => {
      expect((await answered({ "X-Full-Load": place })).opened).toEqual([]);
    },
  );
});
