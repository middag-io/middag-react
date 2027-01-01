/** The connector over the router of Inertia as it is, with a client that the test answers. */
import { http, HttpCancelledError, HttpNetworkError, router } from "@inertiajs/core";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { inertiaTransport, watchReloads } from "../../packages/react-inertia/src/transport";

type Client = ReturnType<typeof http.getClient>;
type Answer = Awaited<ReturnType<Client["request"]>>;

const here = () => window.location.href.split("#")[0]!;
const path = () => window.location.pathname;
/** Inertia reads the answer and opens its page in some turns. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 15));

let sent: { method: string; answer: (url: string) => void; lose: () => void }[] = [];
let breaks = false;
const client: Client = {
  request: ({ method, signal, url }) => {
    if (breaks) throw new Error("before it was sent");
    return new Promise<Answer>((resolve, reject) => {
      const answer = (place: string) =>
        resolve({
          status: 200,
          headers: { "x-inertia": "true" },
          data: JSON.stringify({ component: "Page", url: place, props: {}, version: "1" }),
        });
      const lose = () => reject(new HttpNetworkError("lost", url));
      sent.push({ method, answer, lose });
      signal?.addEventListener("abort", () => reject(new HttpCancelledError(undefined, url)));
    });
  },
};
const sentBy = (method: string) => sent.find((one) => one.method === method);

let held: string[] = [];
let asked: string[] = [];
let offs: (() => void)[] = [];

beforeAll(async () => {
  http.setClient(client);
  router.init({
    initialPage: { component: "Page", url: "/", props: { errors: {} }, version: "1" } as never,
    resolveComponent: async () => ({}) as never,
    swapComponent: async () => {},
  });
  await settled();
});

beforeEach(async () => {
  router.visit("/");
  sent.at(-1)!.answer("/");
  await settled();
  expect(path()).toBe("/");
  [sent, held, asked, breaks] = [[], [], [], false];
  offs = [
    watchReloads(),
    inertiaTransport.on("sentAway", ({ url }) => {
      held.push(new URL(url).pathname);
      return false;
    }),
    inertiaTransport.on("arrived", ({ url, stay }) => {
      asked.push(new URL(url, here()).pathname);
      queueMicrotask(stay);
      return false;
    }),
  ];
});
afterEach(() => {
  offs.forEach((off) => off());
  expect(http.getClient()).toBe(client);
});

describe("a part that loads again inside the `before` of a save", () => {
  const cases = (["connector", "Inertia"] as const).flatMap((who) =>
    [true, false].flatMap((stopped) =>
      ["/", "/save"].map((place) => ({ who, stopped, place, how: stopped ? "stopped" : "sent" })),
    ),
  );

  it.each(cases)(
    "leaves the save with its own check: by the $who, $how, and a save at $place",
    async ({ who, stopped, place }) => {
      let began = false;
      offs.push(
        inertiaTransport.on("before", ({ method }) => {
          if (method === "get") return stopped ? false : undefined;
          if (began) return undefined;
          began = true;
          (who === "connector" ? inertiaTransport : router).reload({ only: ["part"] });
          return undefined;
        }),
      );
      const onBefore = vi.fn();
      const more = { onBefore } as object;
      inertiaTransport.visit(place, { method: "post", data: { a: 1 }, ...more });
      expect(sent.map(({ method }) => method)).toEqual(stopped ? ["post"] : ["get", "post"]);
      // Who calls the connector keeps what it asked of Inertia.
      expect(onBefore).toHaveBeenCalledTimes(1);

      sentBy("post")!.answer("/saved");
      await settled();
      expect([asked, path()]).toEqual([["/saved"], "/"]);
      sentBy("get")?.answer("/login");
      await settled();
      // A save that goes to another address ends the reload, by Inertia itself.
      const isHeld = !stopped && place === "/";
      expect([held, path()]).toEqual([isHeld ? ["/login"] : [], "/"]);
    },
  );
});

describe("a check", () => {
  it("ends with the turn when the reload was stopped", async () => {
    const off = inertiaTransport.on("before", () => false);
    router.reload({ only: ["part"] });
    off();
    await settled();
    expect(http.getClient()).toBe(client);
    router.visit(here());
    sentBy("get")!.answer("/next");
    await settled();
    expect([held, path()]).toEqual([[], "/next"]);
  });

  it("is for one request, and not for a link to the same address in the same turn", async () => {
    router.reload({ only: ["part"] });
    router.visit(here());
    expect(sent).toHaveLength(2);
    sent[1]!.answer("/next");
    await settled();
    expect([held, path()]).toEqual([[], "/next"]);
  });
});

describe("a save that never went out", () => {
  const save = (more: object) =>
    inertiaTransport.visit("/save", { method: "post", data: { a: 1 }, ...more });
  /** A reload is told, and not kept in silence for a save that never ends. */
  const isForgotten = async () => {
    inertiaTransport.reload({ only: ["part"] });
    sentBy("get")!.answer("/login");
    await settled();
    expect(held).toEqual(["/login"]);
  };

  it("ends as one that failed when the client throws", async () => {
    const lost = vi.fn((event: Event) => event.preventDefault());
    offs.push(router.on("networkError", lost));
    const onFinish = vi.fn();
    breaks = true;
    save({ onFinish });
    await settled();
    breaks = false;
    expect([lost.mock.calls.length, onFinish.mock.calls.length]).toEqual([1, 1]);
    await isForgotten();
  });

  it("is forgotten when who asked for it throws", async () => {
    const onBefore = () => {
      throw new Error("no");
    };
    expect(() => save({ onBefore })).toThrow("no");
    await isForgotten();
  });
});

describe("a request that is lost", () => {
  /** What Inertia does with the error after everybody heard of it. */
  const thrown = () => {
    const said: boolean[] = [];
    const hear = (event: Event) => {
      said.push(!event.defaultPrevented);
      // Not in the middle of the tests.
      event.preventDefault();
    };
    document.addEventListener("inertia:networkError", hear);
    offs.push(() => document.removeEventListener("inertia:networkError", hear));
    return said;
  };
  const told = () => {
    const listener = vi.fn();
    offs.push(inertiaTransport.on("networkError", listener));
    return listener;
  };

  it("is told, and not thrown where nobody can catch it", async () => {
    const [listener, said] = [told(), thrown()];
    const onFinish = vi.fn();
    inertiaTransport.reload({ only: ["part"], onFinish });
    sentBy("get")!.lose();
    await settled();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(said).toEqual([false]);
  });

  it("is thrown by Inertia when nobody hears of it", async () => {
    const said = thrown();
    inertiaTransport.reload({ only: ["part"] });
    sentBy("get")!.lose();
    await settled();
    expect(said).toEqual([true]);
  });

  it("does not hide an error of the code", async () => {
    const [listener, said] = [told(), thrown()];
    const onSuccess = () => {
      throw new Error("of the code");
    };
    inertiaTransport.reload({ only: ["part"], onSuccess });
    sentBy("get")!.answer("/");
    await settled();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(said).toEqual([true]);
  });

  /** Loses a page that was loaded before it was asked for: Inertia rejects its promise. */
  const losePrefetch = async (url: string, meanwhile = () => {}) => {
    const others = process.listeners("unhandledRejection");
    process.removeAllListeners("unhandledRejection");
    process.on("unhandledRejection", () => {});
    try {
      router.prefetch(url);
      await settled();
      meanwhile();
      sentBy("get")!.lose();
      await settled();
    } finally {
      process.removeAllListeners("unhandledRejection");
      others.forEach((one) => process.on("unhandledRejection", one));
    }
  };

  const opens = async (url: string) => {
    router.visit(url);
    expect(sent).toHaveLength(2);
    sent[1]!.answer(url);
    await settled();
    expect(path()).toBe(url);
  };

  it("leaves a link working after its page was lost before it was asked for", async () => {
    told();
    await losePrefetch("/next");
    await opens("/next");
  });

  it("leaves that link working also when somebody else connects in the meantime", async () => {
    told();
    await losePrefetch("/next", () => offs.push(watchReloads()));
    await opens("/next");
  });

  it("leaves that link working in an app that sets the transport by hand", async () => {
    vi.resetModules();
    // One that nobody connected.
    const { inertiaTransport: byHand } = await import("../../packages/react-inertia/src/transport");
    expect(byHand).not.toBe(inertiaTransport);
    const listener = vi.fn();
    offs.push(byHand.on("networkError", listener));
    await losePrefetch("/next");
    expect(listener).toHaveBeenCalledTimes(1);
    await opens("/next");
  });

  it("is not thrown after a page that was loaded before it was asked for ended", async () => {
    told();
    await losePrefetch("/other");
    const said = thrown();
    inertiaTransport.reload({ only: ["part"] });
    sent.at(-1)!.lose();
    await settled();
    expect(said).toEqual([false]);
  });
});
