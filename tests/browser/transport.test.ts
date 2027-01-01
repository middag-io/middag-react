// @vitest-environment node
/**
 * The two connectors in real browsers: Inertia, and the one of
 * examples/fetch-transport that has no Inertia and no React.
 *
 * Every question is asked the same way of both, because a page must not depend
 * on who carries its visits. The back button is asked again in a browser that
 * has no Navigation API.
 *
 * A missing engine is skipped on a developer's machine and fails in CI.
 */
import path from "node:path";
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserContext,
  type BrowserType,
  type Page,
} from "playwright-core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { pages } from "../../examples/fetch-transport/server";
import { serve, serveOther } from "./app/server";

type Server = Awaited<ReturnType<typeof serve>>;

interface Logged {
  path: string;
  only: string;
  prefetch: boolean;
  type: string;
  body: string;
}

const ENGINES: ReadonlyArray<readonly [string, BrowserType]> = [
  ["chromium", chromium],
  ["firefox", firefox],
  ["webkit", webkit],
];

async function launch(engine: BrowserType): Promise<Browser | null> {
  try {
    return await engine.launch();
  } catch (error) {
    if (process.env.CI) throw error;
    return null;
  }
}

/** Waits until `read` gives `expected`, and says what it gave when it never does. */
const settles = <T>(read: () => T | Promise<T>, expected: T) =>
  expect.poll(read, { timeout: 8000, interval: 50 }).toEqual(expected);

let server: Server;
let other: Awaited<ReturnType<typeof serveOther>>;

beforeAll(async () => {
  other = await serveOther();
  server = await serve();
}, 60_000);
afterAll(async () => {
  await server.close();
  await other.close();
});

describe.each(ENGINES)("in %s", (engine, type) => {
  let browser: Browser | null;
  let context: BrowserContext;
  let page: Page;
  let errors: string[];

  beforeAll(async () => {
    browser = await launch(type);
  }, 60_000);
  afterAll(async () => browser?.close());

  async function start(address: string) {
    errors = [];
    page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(address, { waitUntil: "domcontentloaded" });
    await page.locator("h1").first().waitFor();
    await page.evaluate(() => {
      window.firstLoad = true;
    });
  }

  /** Opens another page. What is on its way for the one before is cut, and WebKit calls it an error. */
  async function open(address: string) {
    await page.goto(address);
    errors = [];
  }

  beforeEach(async (test) => {
    if (!browser) return test.skip("this engine is not installed");
    context = await browser.newContext();
    context.setDefaultTimeout(8000);
    return undefined;
  });
  afterEach(async () => {
    await context?.close();
  });

  const neverReloaded = () => page.evaluate(() => window.firstLoad === true);
  const at = () => new URL(page.url()).pathname;
  const heading = () => page.locator("h1").first().innerText();
  const link = (name: string) => page.getByRole("link", { name, exact: true }).first();
  const seen = (text: string) => page.getByText(text, { exact: true }).first().waitFor();
  /** The question about what was typed. */
  const question = () => page.getByRole("dialog", { name: "Unsaved changes" });
  const answer = (name: "Cancel" | "Leave" | "Stay here") =>
    question().getByRole("button", { name }).click();
  const title = () => page.locator("form input[type=text]").first();
  const log = async () =>
    (await (await context.request.get(`${server.url}/log`)).json()) as Logged[];

  describe.each([
    ["Inertia", "/i"],
    ["fetch", "/f"],
  ])("with %s", (_connector, base) => {
    it("loads a part after the page, and one when it comes near the screen", async () => {
      await start(server.url + base);
      await seen("ARRIVED-LATE");
      expect(await page.getByText("ARRIVED-BELOW").count()).toBe(0);

      await page.getByText("line 89").first().scrollIntoViewIfNeeded();
      await page.mouse.wheel(0, 100_000);
      await seen("ARRIVED-BELOW");
      expect(errors).toEqual([]);
    });

    it("opens a link, goes back and goes forward with no full load", async () => {
      await start(server.url + base);
      await link("Other").click();
      await settles(heading, "Other page");
      expect(at()).toBe(`${base}/other`);

      await page.goBack();
      await settles(heading, "List page");
      await seen("ARRIVED-LATE");
      await page.goForward();
      await settles(heading, "Other page");
      expect(at()).toBe(`${base}/other`);
      expect(await neverReloaded()).toBe(true);
      expect(errors).toEqual([]);
    });

    describe.each([["the Navigation API"], ["no Navigation API"]])("and %s", (api) => {
      it("asks before leaving what was typed, by the link and by the back button", async () => {
        if (api === "no Navigation API") {
          await context.addInitScript(() => {
            Object.defineProperty(window, "navigation", { value: undefined });
          });
        }
        await start(server.url + base);
        await link("Other").click();
        await settles(heading, "Other page");
        await link("New").click();
        await settles(heading, "Form page");
        await title().fill("my text");

        // By the keyboard: Safari gives no focus to a link that the mouse clicked.
        await link("Other").press("Enter");
        await question().waitFor();
        expect(at()).toBe(`${base}/new`);
        await answer("Cancel");
        await question().waitFor({ state: "detached" });
        expect(await link("Other").evaluate((a) => a === document.activeElement)).toBe(true);

        // Twice: the page that stayed must be able to ask again.
        for (const times of [1, 2]) {
          await page.evaluate(() => window.history.back());
          await question().waitFor();
          await settles(at, `${base}/new`);
          await answer("Cancel");
          await question().waitFor({ state: "detached" });
          expect(await title().inputValue(), `time ${times}`).toBe("my text");
          expect(await heading()).toBe("Form page");
        }

        await page.evaluate(() => window.history.back());
        await question().waitFor();
        await settles(at, `${base}/new`);
        await answer("Leave");
        await settles(heading, "Other page");
        expect(at()).toBe(`${base}/other`);
        await page.evaluate(() => window.history.back());
        await settles(heading, "List page");
        expect(await neverReloaded()).toBe(true);
        expect(errors).toEqual([]);
      });
    });

    it("does not ask when nothing was typed, or when it was undone", async () => {
      await start(`${server.url}${base}/other`);
      for (const text of ["", "my text"]) {
        await link("New").click();
        await settles(heading, "Form page");
        await title().fill(text);
        await title().fill("");
        await page.evaluate(() => window.history.back());
        await settles(heading, "Other page");
        await link("New").click();
        await settles(heading, "Form page");
        await link("Other").click();
        await settles(heading, "Other page");
      }
      expect(await question().count()).toBe(0);
      expect(errors).toEqual([]);
    });

    it("goes to the link that was asked for, when the person agrees", async () => {
      await start(`${server.url}${base}/new`);
      await title().fill("my text");
      await link("Other").click();
      await answer("Leave");
      await settles(heading, "Other page");
      expect(at()).toBe(`${base}/other`);
      expect(await neverReloaded()).toBe(true);
      expect(errors).toEqual([]);
    });

    it("keeps the page mounted when a save is refused, and leaves when it is accepted", async () => {
      await start(`${server.url}${base}/new`);
      const field = title();
      await field.fill("bad");
      await field.evaluate((input) => input.setAttribute("data-same", "yes"));
      await page.getByRole("button", { name: "Save" }).click();
      await settles(() => page.evaluate(() => window.finished.length), 1);
      expect(at()).toBe(`${base}/new`);
      expect(await field.inputValue()).toBe("bad");
      expect(await field.getAttribute("data-same")).toBe("yes");

      await field.fill("good");
      await page.getByRole("button", { name: "Save" }).click();
      await settles(heading, "List page");
      expect(at()).toBe(base);
      expect(errors).toEqual([]);
    });

    it("shows why the server refused a save, and keeps the text", async () => {
      await start(`${server.url}${base}/new`);
      await title().fill("bad");
      await page.getByRole("button", { name: "Save" }).click();
      await seen("REFUSED");
      expect(await title().inputValue()).toBe("bad");

      await link("Other").click();
      await question().waitFor();
      expect(errors).toEqual([]);
    });

    it("gives the errors of a refused save to who sent it", async () => {
      await start(`${server.url}${base}/new`);
      const errorsOf = page.evaluate(
        (address) =>
          new Promise<Record<string, string>>((resolve, reject) =>
            window.router.post(
              address,
              { title: "bad" },
              { onError: resolve, onFinish: () => setTimeout(() => reject("no onError"), 500) },
            ),
          ),
        `${base}/save`,
      );
      expect(await errorsOf).toEqual({ title: "REFUSED" });
    });

    it("keeps what was typed when the same page comes back or a part loads again", async () => {
      await start(`${server.url}${base}/new`);
      const mark = () => title().evaluate((input) => input.setAttribute("data-same", "yes"));
      const same = () => title().getAttribute("data-same");
      const ends = (send: (address: string) => void) =>
        page
          .evaluate(`window.finished = []; (${send.toString()})(${JSON.stringify(base)})`)
          .then(() => settles(() => page.evaluate(() => window.finished), ["completed"]));

      await title().fill("my text");
      await mark();
      await ends(() => window.router.reload({ only: ["contract"] }));
      expect([await title().inputValue(), await same()]).toEqual(["my text", "yes"]);

      // The server takes this one and sends the same page, with no value.
      await title().fill("again");
      await page.evaluate(() => (window.finished = []));
      await page.getByRole("button", { name: "Save" }).click();
      await settles(() => title().inputValue(), "");
      expect(at()).toBe(`${base}/new`);
      expect(await same()).toBe("yes");

      await ends((base) =>
        window.router.post(`${base}/save`, { title: "again" }, { preserveState: false }),
      );
      await settles(same, null);
      expect(errors).toEqual([]);
    });

    it("keeps the whole history when a button is refused, with the Navigation API", async (test) => {
      await start(server.url + base);
      if (!(await page.evaluate(() => "navigation" in window))) test.skip("this browser has none");
      const entries = () =>
        page.evaluate(() => {
          const { navigation } = window as unknown as {
            navigation: { entries(): { url: string }[]; currentEntry: { index: number } };
          };
          const paths = navigation.entries().map((entry) => new URL(entry.url).pathname);
          return { paths: paths.slice(-3), at: navigation.currentEntry.index - paths.length + 3 };
        });

      await link("New").click();
      await settles(heading, "Form page");
      await link("Other").click();
      await settles(heading, "Other page");
      await page.evaluate(() => window.history.back());
      await settles(heading, "Form page");
      await title().fill("my text");

      const before = { paths: [base, `${base}/new`, `${base}/other`], at: 1 };
      for (const step of [1, -1, 1]) {
        await page.evaluate((n) => window.history.go(n), step);
        await question().waitFor();
        await settles(entries, before);
        await answer("Cancel");
        await question().waitFor({ state: "detached" });
        expect(await title().inputValue()).toBe("my text");
      }

      await page.evaluate(() => window.history.forward());
      await question().waitFor();
      await settles(entries, before);
      await answer("Leave");
      await settles(heading, "Other page");
      expect(await entries()).toEqual({ ...before, at: 2 });
      expect(errors).toEqual([]);
    });

    it("leaves a link of another site to the browser, with nothing of the connector", async () => {
      for (const open of [
        () => link("Elsewhere").click(),
        () => page.evaluate((url) => window.router.visit(url), other.url),
        () => page.evaluate((url) => window.transport.visit(url), other.url),
      ]) {
        await start(`${server.url}${base}/other`);
        other.asked.length = 0;
        await link("Elsewhere").hover();
        await page.waitForTimeout(200);
        expect(other.asked).toEqual([]);

        await open();
        await settles(heading, "Another site");
        expect(other.asked.map(({ method, path }) => [method, path])).toEqual([["GET", "/there"]]);
        const { headers } = other.asked[0]!;
        expect(headers["sec-fetch-mode"] ?? "navigate").toBe("navigate");
        expect(Object.keys(headers).filter((name) => /^x-|token/.test(name))).toEqual([]);
        await page.close();
      }
    });

    it("sends nothing to another site", async () => {
      await start(`${server.url}${base}/other`);
      other.asked.length = 0;
      const said = await page.evaluate((url) => {
        const { router, transport } = window;
        const attempts = [
          () => router.post(url, { a: 1 }),
          () => router.put(url, { a: 1 }),
          () => router.patch(url, { a: 1 }),
          () => router.delete(url),
          () => transport.visit(url, { method: "post", data: { a: 1 } }),
        ];
        transport.prefetch?.(url);
        return attempts.map((attempt) => {
          try {
            attempt();
            return "sent";
          } catch (error) {
            return (error as Error).message;
          }
        });
      }, other.url);
      expect(said).toHaveLength(5);
      for (const message of said) expect(message).toContain("not of this site");
      await page.waitForTimeout(300);
      expect(other.asked).toEqual([]);
      expect(at()).toBe(`${base}/other`);
    });

    describe("when the answer to a save is a page that only the browser opens", () => {
      const first = () => page.getByLabel("first", { exact: true });
      const second = () => page.getByLabel("second", { exact: true });
      const save = () => page.getByRole("button", { name: "Save first" }).click();
      let questions: string[];

      beforeEach(async () => {
        await start(`${server.url}${base}/pay`);
        questions = [];
        page.on("dialog", (dialog) => {
          questions.push(dialog.type());
          void dialog.dismiss();
        });
      });

      it("opens it with no question, on another site and on the same address", async () => {
        await first().click();
        await page.keyboard.type("here");
        await save();
        await settles(neverReloaded, false);
        await settles(heading, "Pay page");
        expect(await first().inputValue()).toBe("");

        await first().click();
        await page.keyboard.type("good");
        await save();
        await settles(heading, "Another site");
        expect(questions).toEqual([]);
      });

      it("stays with a notice when the server did not say that it took the text", async () => {
        await first().click();
        await page.keyboard.type("expired");
        await save();
        await page.getByText("Your session may have ended").waitFor();
        expect(questions).toEqual([]);
        expect(await heading()).toBe("Pay page");
        expect(await first().inputValue()).toBe("expired");
        await link("Other").click();
        await question().waitFor();
      });

      it("asks for the text of another form, and only for it", async () => {
        await second().click();
        await page.keyboard.type("mine");
        await first().click();
        await page.keyboard.type("good");
        await save();
        await question().getByText("What you saved is saved").waitFor();
        await answer("Stay here");
        await question().waitFor({ state: "detached" });
        expect(await heading()).toBe("Pay page");
        expect([await first().inputValue(), await second().inputValue()]).toEqual(["good", "mine"]);

        await second().fill("");
        await link("Other").click();
        await settles(heading, "Other page");
        // The browser asks nothing after us.
        expect(questions).toEqual([]);
      });

      it("opens it when the person leaves the text of another form, with one question", async () => {
        await second().click();
        await page.keyboard.type("mine");
        await first().click();
        await page.keyboard.type("good");
        await save();
        await question().waitFor();
        await answer("Leave");
        await settles(heading, "Another site");
        expect(questions).toEqual([]);
      });
    });

    describe("when the answer to a save is another page, and another form has text", () => {
      const first = () => page.getByLabel("first", { exact: true });
      const second = () => page.getByLabel("second", { exact: true });
      const save = () => page.getByRole("button", { name: "Save first" }).click();

      beforeEach(async () => {
        await start(`${server.url}${base}/both`);
        await second().fill("mine");
      });

      it("asks, stays with both texts, and counts the first as saved", async () => {
        await first().fill("good");
        await save();
        await question().getByText("What you saved is saved").waitFor();
        expect(at()).toBe(`${base}/both`);
        await answer("Stay here");
        await question().waitFor({ state: "detached" });
        await page
          .getByRole("button", { name: "Save first" })
          .and(page.locator(":enabled"))
          .waitFor();
        expect([await first().inputValue(), await second().inputValue()]).toEqual(["good", "mine"]);
        expect([at(), await heading()]).toEqual([`${base}/both`, "Both page"]);

        // Only the second one is in the way now, and it goes when it is saved.
        await second().fill("good");
        await page.getByRole("button", { name: "Save second" }).click();
        await settles(heading, "List page");
        expect(errors).toEqual([]);
      });

      it("opens the page when the person leaves the text", async () => {
        await first().fill("good");
        await save();
        await question().waitFor();
        await answer("Leave");
        await settles(heading, "List page");
        expect(at()).toBe(base);
        expect(await neverReloaded()).toBe(true);
        expect(errors).toEqual([]);
      });

      it("does not ask when the save was refused, nor when the page is the same", async () => {
        await first().fill("bad");
        await save();
        await seen("REFUSED");
        expect(await question().count()).toBe(0);
        expect(await second().inputValue()).toBe("mine");
      });

      it("does not ask when nothing else was typed", async () => {
        await second().fill("");
        await first().fill("good");
        await save();
        await settles(heading, "List page");
        expect(await question().count()).toBe(0);
      });
    });

    describe("when a part is sent to another page while a save is on its way", () => {
      const first = () => page.getByLabel("first", { exact: true });
      const second = () => page.getByLabel("second", { exact: true });
      const texts = async () => [await first().inputValue(), await second().inputValue()];
      const answerSave = () => context.request.get(`${server.url}/answer-saves`);
      /** Sends the save, and waits until a part and the whole page were sent elsewhere. */
      const save = async (text: string) => {
        await second().fill("mine");
        await first().fill(text);
        await log();
        await page.getByRole("button", { name: "Save first" }).click();
        const seenPaths: string[] = [];
        const sentAway = async () => {
          seenPaths.push(...(await log()).map(({ path: one }) => one));
          return seenPaths.filter((one) => one === `${base}/other`).length;
        };
        await expect.poll(sentAway, { timeout: 8000, interval: 50 }).toBeGreaterThan(0);
        const before = await sentAway();
        await page.evaluate(() => window.router.reload());
        await expect.poll(sentAway, { timeout: 8000, interval: 50 }).toBeGreaterThan(before);
        // Long enough for the page to change, and the save is still on its way.
        await page.waitForTimeout(150);
        expect(seenPaths).not.toContain(base);
        expect(await question().count()).toBe(0);
        expect([await heading(), ...(await texts())]).toEqual(["Busy page", text, "mine"]);
      };

      beforeEach(() => start(`${server.url}${base}/busy`));
      // One that nobody let go would be of the next test.
      afterEach(answerSave);

      it("asks only when the save is answered, and counts it as saved then", async () => {
        await save("good");
        await answerSave();
        await question().getByText("What you saved is saved").waitFor();
        await answer("Stay here");
        await question().waitFor({ state: "detached" });
        expect([await heading(), ...(await texts())]).toEqual(["Busy page", "good", "mine"]);
        // Only the second one is not saved.
        await second().fill("");
        await link("Other").click();
        await settles(heading, "Other page");
        expect(errors).toEqual([]);
      });

      it("keeps both texts when the save is refused, and still asks for them", async () => {
        await save("bad");
        await answerSave();
        await seen("REFUSED");
        expect(await question().count()).toBe(0);
        expect([await heading(), ...(await texts())]).toEqual(["Busy page", "bad", "mine"]);
        await second().fill("");
        await link("Other").click();
        await question().waitFor();
        expect(await heading()).toBe("Busy page");
        expect(errors).toEqual([]);
      });

      it("stays where the person went, when the save is answered after they left", async () => {
        await save("good");
        await link("Other").click();
        await question().waitFor();
        await answer("Leave");
        await settles(heading, "Other page");
        await answerSave();
        await page.waitForTimeout(400);
        expect([at(), await heading()]).toEqual([`${base}/other`, "Other page"]);
        expect(await question().count()).toBe(0);
        expect(errors).toEqual([]);
      });

      it("opens the page of the save when the person leaves the other text", async () => {
        await save("good");
        await answerSave();
        await question().getByText("What you saved is saved").waitFor();
        await answer("Leave");
        await settles(heading, "List page");
        await page.waitForTimeout(400);
        expect(at()).toBe(base);
        expect(errors).toEqual([]);
      });
    });

    it("loads the whole page again with no other visit, and keeps what was typed", async () => {
      await start(`${server.url}${base}/new`);
      await title().fill("my text");
      await title().evaluate((input) => input.setAttribute("data-same", "yes"));
      await page.evaluate(() => {
        window.finished = [];
        window.router.reload();
      });
      await settles(() => page.evaluate(() => window.finished), ["completed"]);
      expect([await title().inputValue(), await title().getAttribute("data-same")]).toEqual([
        "my text",
        "yes",
      ]);
      expect(at()).toBe(`${base}/new`);
      expect(await neverReloaded()).toBe(true);
      expect(errors).toEqual([]);
    });

    it("opens the page that a reload was sent to, with its address, when nothing is typed", async () => {
      await start(`${server.url}${base}/guarded`);
      await context.request.get(`${server.url}/session/redirect`);
      try {
        await page.evaluate(() => window.router.reload());
        await settles(heading, "Other page");
        await settles(at, `${base}/other`);
        expect(await neverReloaded()).toBe(true);
        expect(await question().count()).toBe(0);
        expect(errors).toEqual([]);
      } finally {
        await context.request.get(`${server.url}/session/on`);
      }
    });

    it("asks once when the back button is used again with the question open", async () => {
      await start(`${server.url}${base}/other`);
      await link("New").click();
      await settles(heading, "Form page");
      await title().fill("my text");
      for (let times = 0; times < 2; times += 1) {
        await page.evaluate(() => window.history.back());
        await question().waitFor();
        await settles(at, `${base}/new`);
        await page.waitForTimeout(150);
      }
      expect(await question().count()).toBe(1);
      expect(await title().inputValue()).toBe("my text");
      await answer("Leave");
      await settles(heading, "Other page");
      expect(at()).toBe(`${base}/other`);
      expect(errors).toEqual([]);
    });

    it("does not open the page of a save that was left behind with its question open", async () => {
      await start(`${server.url}${base}/both`);
      await page.getByLabel("second", { exact: true }).fill("mine");
      await page.getByLabel("first", { exact: true }).fill("good");
      await page.getByRole("button", { name: "Save first" }).click();
      await question().getByText("What you saved is saved").waitFor();
      await page.evaluate((to) => window.router.visit(to), `${base}/tags`);
      await answer("Leave");
      await settles(heading, "Tags page");
      await page.waitForTimeout(400);
      expect([at(), await heading()]).toEqual([`${base}/tags`, "Tags page"]);
      expect(await question().count()).toBe(0);
      expect(errors).toEqual([]);
    });

    describe("with a form in a tab", () => {
      const tab = (name: string) => page.getByRole("tab", { name });
      const typed = () => page.getByLabel("first", { exact: true });

      beforeEach(async () => {
        await start(`${server.url}${base}/tabs`);
        await typed().fill("mine");
      });

      it("keeps the text while another tab is open, out of the reach of the keyboard", async () => {
        await tab("Tab B").click();
        await page.getByLabel("second", { exact: true }).waitFor();
        expect(await typed().isVisible()).toBe(false);
        expect(await page.getByRole("tab", { name: "Tab A Unsaved changes" }).count()).toBe(1);
        await tab("Tab B").focus();
        const reached = new Set<string>();
        for (let n = 0; n < 12; n += 1) {
          await page.keyboard.press(type === webkit ? "Alt+Tab" : "Tab");
          reached.add(
            await page.evaluate(
              () => (document.activeElement as HTMLInputElement | null)?.name ?? "",
            ),
          );
        }
        expect(await page.evaluate(() => document.activeElement?.closest("[hidden]"))).toBeNull();

        await link("Other").click();
        await question().waitFor();
        await answer("Cancel");
        await tab("Tab A").click();
        expect(await typed().inputValue()).toBe("mine");
        expect(errors).toEqual([]);
      });

      it("stops what updates by itself, and measures again what is drawn by its width", async () => {
        const bars = page.locator(".recharts-surface").first();
        await bars.waitFor();
        const width = async () => Math.round((await bars.boundingBox())?.width ?? 0);
        const before = await width();
        expect(before).toBeGreaterThan(100);

        await tab("Tab B").click();
        await page.waitForTimeout(400);
        await log();
        await page.waitForTimeout(900);
        expect((await log()).filter(({ only }) => only !== "")).toEqual([]);
        await page.setViewportSize({ width: 700, height: 800 });
        await tab("Tab A").click();
        await settles(async () => (await width()) > 100 && (await width()) < before, true);
        await expect
          .poll(async () => (await log()).filter(({ only }) => only !== "").length, {
            timeout: 8000,
          })
          .toBeGreaterThan(0);
        expect(errors).toEqual([]);
      });
    });

    it("goes to the next row when one is deleted after a question", async () => {
      await start(`${server.url}${base}/rows`);
      const row = () =>
        page.evaluate(() => document.activeElement?.closest("tr")?.textContent ?? "");
      const remove = async (name: string) => {
        const button = page.getByRole("row", { name }).getByRole("button", { name: "Delete" });
        await button.focus();
        await page.keyboard.press("Enter");
        const dialog = page.getByRole("dialog");
        await dialog.getByTestId("confirm-dialog-confirm").click();
        await dialog.waitFor({ state: "detached" });
        await page.getByRole("row", { name }).waitFor({ state: "detached" });
      };
      await remove("row 4");
      await settles(async () => (await row()).startsWith("row 5"), true);
      await remove("row 6");
      await settles(async () => (await row()).startsWith("row 5"), true);
      expect(errors).toEqual([]);
    });

    it("sends a file", async () => {
      await start(`${server.url}${base}/new`);
      await title().fill("good");
      await page
        .locator("input[type=file]")
        .setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("FILE-BODY") });
      await log();
      await page.getByRole("button", { name: "Save" }).click();
      await settles(heading, "List page");

      const [sent] = (await log()).filter((entry) => entry.path === `${base}/save`);
      expect(sent?.type).toBe("multipart/form-data");
      expect(sent?.body).toContain('filename="a.txt"');
      expect(sent?.body).toContain("FILE-BODY");
      expect(errors).toEqual([]);
    });

    it("says that the connection was lost or that the server broke, and stays", async () => {
      await start(`${server.url}${base}/other`);
      await link("Lost").click();
      await page.locator("[data-sonner-toast]").first().waitFor();
      expect(at()).toBe(`${base}/other`);
      const lost = await page.locator("[data-sonner-toast]").first().innerText();

      await link("Broken").click();
      await settles(() => page.locator("[data-sonner-toast]").count(), 2);
      expect(at()).toBe(`${base}/other`);
      expect(await heading()).toBe("Other page");
      const all = await page.locator("[data-sonner-toast]").allInnerTexts();
      expect(new Set(all).size, "the two failures have their own message").toBe(2);
      expect(all).toContain(lost);
      expect(errors).toEqual([]);
    });

    it("keeps the place of the keyboard when a tag is taken out", async () => {
      await start(`${server.url}${base}/tags`);
      const remove = (name: string) => page.getByRole("button", { name: new RegExp(` ${name}$`) });
      const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
      await remove("one").focus();
      await page.keyboard.press("Enter");
      await settles(async () => (await focused())?.endsWith(" two"), true);
      await page.keyboard.press("Enter");
      await settles(() => page.evaluate(() => document.activeElement?.tagName), "INPUT");
      expect(errors).toEqual([]);
    });

    it("polls a server that is slower than the interval", async () => {
      await start(`${server.url}${base}/slow-poll`);
      const tick = async () =>
        Number(
          (
            await page
              .getByText(/^tick \d+$/)
              .first()
              .innerText()
          ).slice(5),
        );
      await expect.poll(tick, { timeout: 8000, interval: 50 }).toBeGreaterThan(0);
      const first = await tick();
      await expect.poll(tick, { timeout: 8000, interval: 50 }).toBeGreaterThan(first);

      // One is on its way, and its answer does not bring the old page back.
      await page.evaluate((address) => window.router.visit(address), `${base}/other`);
      await settles(heading, "Other page");
      await page.waitForTimeout(1500);
      expect(await heading()).toBe("Other page");
      expect(errors).toEqual([]);
    });

    it("says outside the tab that the save of a hidden form was refused", async () => {
      const tab = (name: string) => page.getByRole("tab", { name });
      const typed = () => page.getByLabel("first", { exact: true });
      const notice = () => page.locator("[aria-live]").getByText("“My form” was not saved.");
      const save = () => page.getByRole("button", { name: "Save first" }).click();
      const isSent = () =>
        settles(async () => (await log()).some(({ path }) => path.endsWith("/save-tabs")), true);
      const isAnswered = () => context.request.get(`${server.url}/answer-saves`);
      await start(`${server.url}${base}/slow-tabs`);
      await typed().fill("mine");

      // With the tab open the error is there to be seen, and nothing else says it.
      await save();
      await isSent();
      await isAnswered();
      await seen("REFUSED");
      await page.waitForTimeout(200);
      expect(await notice().count()).toBe(0);

      await save();
      await isSent();
      await tab("Tab B").click();
      await isAnswered();
      await notice().waitFor();
      await tab("Tab A").click();
      await settles(() => notice().count(), 0);
      await seen("REFUSED");
      expect(await typed().inputValue()).toBe("mine");
      expect(errors).toEqual([]);
    });

    it("reads a character as the server does", async () => {
      await start(`${server.url}${base}/text`);
      const field = (name: string) => page.getByLabel(name, { exact: true });
      const save = () => page.getByRole("button", { name: "Save" }).click();
      const refusals = () => page.locator("form [aria-invalid=true]").count();
      const emoji = "\u{1F600}";

      await field("name").fill("João 2");
      await field("most").fill(emoji.repeat(16));
      await field("least").fill(emoji);
      await save();
      await seen("ONLY LETTERS");
      await settles(refusals, 3);

      // One letter, or one emoji, and the field that depends on it is there.
      for (const one of ["é", emoji]) {
        await field("name").fill(one);
        await field("one").waitFor();
      }
      await field("name").fill("João");
      await settles(() => field("one").count(), 0);
      await field("most").fill(emoji.repeat(15));
      await field("least").fill(emoji.repeat(2));
      await log();
      await save();
      await settles(async () => (await log()).some(({ path }) => path.endsWith("/save")), true);
      expect(errors).toEqual([]);
    });

    it("gives twice the time to each request of a server that says nothing", async () => {
      const sent: number[] = [];
      context.on("request", (request) => {
        if (request.url().endsWith("/silent-poll") && request.resourceType() !== "document") {
          sent.push(Date.now());
        }
      });
      await start(`${server.url}${base}/silent-poll`);
      await expect.poll(() => sent.length, { timeout: 12_000 }).toBeGreaterThanOrEqual(5);
      const given = sent.slice(1).map((at, index) => at - sent[index]!);
      // One, two, four and eight intervals. One more each time would be 4 after 3.
      expect(given[3]! / given[2]!).toBeGreaterThan(1.7);
      expect(errors).toEqual([]);
    });

    it("polls, also when one answer never comes, and stops with the page", async () => {
      await start(`${server.url}${base}/poll`);
      // The answer of one may come with the next one, so not every tick is on the screen.
      await page
        .getByText(/^tick ([4-9]|\d\d+)$/)
        .first()
        .waitFor();
      // A request of the page of the test before may arrive after that page was closed.
      const parts = (await log()).filter(
        ({ path, only }) => path.startsWith(`${base}/poll`) && only !== "",
      );
      expect(parts.length).toBeGreaterThanOrEqual(4);
      expect(new Set(parts.map((entry) => entry.only))).toEqual(new Set(["contract"]));

      await page.evaluate((address) => window.router.visit(address), `${base}/other`);
      await settles(heading, "Other page");
      await log();
      await page.waitForTimeout(700);
      expect(await log()).toEqual([]);
      expect(errors).toEqual([]);
    });
  });

  describe("with Inertia, when the server has a new version", () => {
    const publish = (version: string) => context.request.get(`${server.url}/publish/${version}`);
    const notice = () => page.getByText("There is a new version of this page.");
    let questions: string[];

    beforeEach(async () => {
      await start(`${server.url}/i/edit`);
      questions = [];
      page.on("dialog", (dialog) => {
        questions.push(dialog.type());
        void dialog.accept();
      });
      await page.getByText(/^tick \d/).waitFor();
    });
    afterEach(async () => {
      await publish("1");
    });

    it("keeps the text while a part updates by itself, and loads again when it is undone", async () => {
      await title().fill("my text");
      const ticks = () => page.getByText(/^tick \d/).innerText();
      const before = await ticks();
      await settles(async () => (await ticks()) !== before, true);
      expect(await title().inputValue()).toBe("my text");

      await publish("2");
      await notice().waitFor();
      await page.waitForTimeout(800);
      expect(await notice().count()).toBe(1);
      expect(await neverReloaded()).toBe(true);
      expect(await title().inputValue()).toBe("my text");

      // Taken back to what the server had last: nothing is unsaved.
      await title().fill(`saved ${(await ticks()).slice("tick ".length)}`);
      await settles(neverReloaded, false);
      await heading();
      await page.waitForTimeout(500);
      expect(await notice().count()).toBe(0);
      expect(questions).toEqual([]);
    });

    it("never moves the cursor nor changes the field where it is", async () => {
      const ticks = () => page.getByText(/^tick \d/).innerText();
      const passes = async (times: number) => {
        for (let n = 0; n < times; n += 1) {
          const before = await ticks();
          await settles(async () => (await ticks()) !== before, true);
        }
      };
      const caret = () =>
        title().evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]);

      await title().focus();
      const opened = await title().inputValue();
      await title().evaluate((input: HTMLInputElement) => input.setSelectionRange(2, 4));
      await passes(2);
      expect([await title().inputValue(), await caret()]).toEqual([opened, [2, 4]]);

      await page.keyboard.type("X");
      await passes(2);
      await page.keyboard.type("Y");
      expect(await title().inputValue()).toBe(`${opened.slice(0, 2)}XY${opened.slice(4)}`);
      expect(await caret()).toEqual([4, 4]);
    });

    it("asks once when the person leaves by a link", async () => {
      await title().fill("my text");
      await publish("2");
      await link("Other").click();
      await question().waitFor();
      await answer("Leave");
      await settles(at, "/i/other");
      await settles(neverReloaded, false);
      expect(await heading()).toBe("Other page");
      expect(questions).toEqual([]);
    });

    it("goes where the person asked, also when a part says before that the page is old", async () => {
      const go = () => page.evaluate(() => window.router.visit("/i/slow"));
      await go();
      await publish("2");
      await settles(at, "/i/slow");
      expect(await heading()).toBe("Other page");

      await start(`${server.url}/i/edit`);
      await title().fill("my text");
      await go();
      await question().waitFor();
      await publish("3");
      await answer("Leave");
      await settles(at, "/i/slow");
      expect(await heading()).toBe("Other page");
      expect(questions).toEqual([]);
    });

    it("says it, and asks before leaving, with a server slower than the interval", async () => {
      await page.route("**/i/edit", async (route) => {
        const isPart = "x-inertia-partial-data" in route.request().headers();
        if (isPart) await new Promise((done) => setTimeout(done, 700));
        // The page may have stopped it.
        await route.continue().catch(() => {});
      });
      await title().fill("my text");
      await publish("2");
      await notice().waitFor();
      expect(await title().inputValue()).toBe("my text");
      await link("Other").click();
      await question().waitFor();
      await answer("Leave");
      await settles(at, "/i/other");
      await page.waitForTimeout(1500);
      expect(at()).toBe("/i/other");
      expect(await heading()).toBe("Other page");
      expect(questions).toEqual([]);
    });

    it("keeps the text, with the notice, when the visit that was agreed on fails", async () => {
      await page.route("**/i/other", async (route) => {
        await new Promise((done) => setTimeout(done, 1000));
        await route.abort();
      });
      await title().fill("my text");
      await publish("2");
      await notice().waitFor();
      await link("Other").click();
      await question().waitFor();
      await answer("Leave");
      await page.getByText("connection").first().waitFor();
      // The parts go on, and hear again that the page is old.
      await page.waitForTimeout(1000);
      expect(await neverReloaded()).toBe(true);
      expect(await title().inputValue()).toBe("my text");
      expect(await notice().count()).toBe(1);
      expect(questions).toEqual([]);

      await title().fill(`${await title().inputValue()}, again`);
      await link("Other").click();
      await question().waitFor();
    });

    it("keeps the text of a save that nobody knows if it arrived", async () => {
      await title().fill("again");
      await publish("2");
      await page.getByRole("button", { name: "Save" }).click();
      await page.getByText("we do not know if the save arrived").waitFor();
      // The page goes on asking for its parts, and that says less.
      await page.waitForTimeout(1000);
      expect(await page.getByText("we do not know if the save arrived").count()).toBe(1);
      expect(await notice().count()).toBe(0);
      expect(await title().inputValue()).toBe("again");
      expect(await neverReloaded()).toBe(true);
    });

    it("loads again at once when nothing is typed", async () => {
      await publish("2");
      await settles(neverReloaded, false);
      expect(await heading()).toBe("Edit page");
    });
  });

  describe("with Inertia, when what loads again is answered with another page", () => {
    const first = () => page.getByLabel("first", { exact: true });
    const second = () => page.getByLabel("second", { exact: true });
    const session = (state: "on" | "redirect" | "load") =>
      context.request.get(`${server.url}/session/${state}`);
    /** Waits for the answers that came after the session ended: one may be on its way. */
    const askedAgain = async (times = 1) => {
      await log();
      let parts = 0;
      await settles(async () => {
        parts += (await log()).filter(({ path: one }) => one.startsWith("/i/guarded")).length;
        return parts >= times;
      }, true);
      await page.waitForTimeout(150);
    };
    const here = async () => [at(), await heading(), await neverReloaded()];
    const STAYED = ["/i/guarded", "Guarded page", true];
    let questions: string[];

    beforeEach(async () => {
      await start(`${server.url}/i/guarded`);
      questions = [];
      page.on("dialog", (dialog) => {
        questions.push(dialog.type());
        void dialog.accept();
      });
    });
    afterEach(async () => {
      await session("on");
    });

    describe.each(["redirect", "load"] as const)("by a %s", (way) => {
      it("keeps the text when a part updates by itself, and goes when it is undone", async () => {
        await first().fill("mine");
        await second().fill("mine too");
        await session(way);
        await askedAgain();
        expect(await here()).toEqual(STAYED);
        expect([await first().inputValue(), await second().inputValue()]).toEqual([
          "mine",
          "mine too",
        ]);
        await first().fill("");
        await page.waitForTimeout(300);
        expect(await here()).toEqual(STAYED);
        expect(errors).toEqual([]);

        // The next page takes longer than the next update of this one.
        if (way === "redirect") {
          await page.route("**/*", async (route) => {
            if (route.request().isNavigationRequest())
              await new Promise((done) => setTimeout(done, 700));
            // The test may be over by then.
            await route.continue().catch(() => {});
          });
        }
        await second().fill("");
        await settles(heading, "Other page");
        expect(at()).toBe("/i/other");
        expect(questions).toEqual([]);
        // WebKit refuses what a page asks while it is left, and says this by itself.
        expect(errors.filter((said) => !said.endsWith("due to access control checks."))).toEqual(
          [],
        );
      });

      it.each([
        "the whole page",
        "a part",
        "a table that is sorted",
        "a part, by the router of Inertia",
      ])("keeps the text when somebody loads %s again, and says how it ended", async (what) => {
        // Nothing else asks: only what this test sends.
        await page.route("**/i/guarded", (route) =>
          "x-probe" in route.request().headers() ? route.continue() : route.abort(),
        );
        await first().fill("mine");
        await session(way);
        const told = await page.evaluate(
          (kind) =>
            new Promise<string[]>((resolve) => {
              const said: string[] = [];
              const off = window.router.on("finish", ({ outcome }) => void said.push(outcome));
              const options = {
                headers: { "X-Probe": "1" },
                onSuccess: () => void said.push("success"),
                onCancel: () => void said.push("cancel"),
                onFinish: () => {
                  off();
                  resolve(said);
                },
              };
              const only = ["contract"];
              if (kind === "the whole page") window.router.reload(options);
              else if (kind === "a part") window.router.reload({ ...options, only });
              else if (kind === "a part, by the router of Inertia")
                window.inertiaRouter.reload({ ...options, only });
              else window.router.visit("/i/guarded", { ...options, only, preserveState: true });
            }),
          what,
        );
        await page.waitForTimeout(150);
        expect(await here()).toEqual(STAYED);
        expect(await first().inputValue()).toBe("mine");
        expect(questions).toEqual([]);
        // The one of Inertia has no connector in the middle to say it. An update
        // of the table that was on its way may end first.
        if (what !== "a part, by the router of Inertia")
          expect(told.slice(-2)).toEqual(["cancel", "interrupted"]);
        expect(told).not.toContain("success");
      });

      it("opens the other page by itself when nothing is typed", async () => {
        await session(way);
        await settles(heading, "Other page");
        expect(at()).toBe("/i/other");
        expect(questions).toEqual([]);
      });
    });

    it("still changes the address of a part that was asked with other values", async () => {
      await first().fill("mine");
      await page.evaluate(() =>
        window.router.visit("/i/guarded?b=x%20y&a=%5B1%5D", {
          only: ["contract"],
          preserveState: true,
        }),
      );
      await settles(() => new URL(page.url()).searchParams.get("b"), "x y");
      await page.evaluate(() =>
        window.router.reload({ only: ["contract"], data: { c: "3" } } as never),
      );
      await settles(() => new URL(page.url()).searchParams.get("c"), "3");
      expect(await first().inputValue()).toBe("mine");
      expect(await neverReloaded()).toBe(true);
      expect(errors).toEqual([]);
    });

    describe("and Inertia loads two parts later, in the same turn", () => {
      const isOriginal = () =>
        page.evaluate(() => window.inertiaHttp.getClient() === window.inertiaClient);

      beforeEach(async () => {
        await open(`${server.url}/i/groups`);
        await seen("ARRIVED-LATE");
        await seen("ARRIVED-BELOW");
        await first().fill("good");
      });

      it("gives the client of Inertia back, and a save opens its page", async () => {
        expect(await isOriginal()).toBe(true);
        await page.getByRole("button", { name: "Save first" }).click();
        await settles(heading, "List page");
        expect(at()).toBe("/i");
        expect(await isOriginal()).toBe(true);
        expect(errors).toEqual([]);
      });

      it.each(["visit", "reload and visit"])(
        "opens a link by the router of Inertia: %s",
        async (how) => {
          await page.evaluate((what) => {
            if (what !== "visit") {
              window.router.reload({ only: ["late"] });
              window.inertiaRouter.reload({ only: ["below"] });
            }
            window.inertiaRouter.visit("/i/sent-on");
          }, how);
          await answer("Leave");
          await settles(heading, "Other page");
          expect(at()).toBe("/i/other");
          expect(await isOriginal()).toBe(true);
          expect(errors).toEqual([]);
        },
      );
    });

    describe("and a save begins inside the start of a reload", () => {
      const saveInside = () =>
        page.evaluate(() => {
          const off = window.router.on("start", () => {
            off();
            const save = [...document.querySelectorAll("button")].find((button) =>
              button.textContent?.includes("Save first"),
            );
            save!.click();
          });
          window.router.reload();
        });

      beforeEach(async () => {
        await open(`${server.url}/i/both`);
        await settles(heading, "Both page");
      });

      it("opens the page of the save", async () => {
        await first().fill("good");
        await saveInside();
        await settles(heading, "List page");
        expect(at()).toBe("/i");
        expect(errors).toEqual([]);
      });

      it("asks for the text of another form", async () => {
        await first().fill("good");
        await second().fill("mine");
        await saveInside();
        await question().getByText("What you saved is saved").waitFor();
        await answer("Stay here");
        await question().waitFor({ state: "detached" });
        expect([await heading(), await second().inputValue()]).toEqual(["Both page", "mine"]);
        expect(errors).toEqual([]);
      });
    });

    it("asks for the text of another form when a save has the option of an instant visit", async () => {
      await open(`${server.url}/i/both`);
      await second().fill("mine");
      await first().fill("good");
      await page.evaluate(() => {
        const { transport } = window;
        const send = transport.visit;
        transport.visit = (url, options) => send(url, { ...options, component: "Page" } as never);
      });
      await page.getByRole("button", { name: "Save first" }).click();
      await question().getByText("What you saved is saved").waitFor();
      expect([await heading(), await second().inputValue()]).toEqual(["Both page", "mine"]);
      await answer("Leave");
      await settles(heading, "List page");
      expect(errors).toEqual([]);
    });
  });

  describe.each([
    ["Inertia", "/i"],
    ["fetch", "/f"],
  ])("with %s, when the session may have ended", (_connector, base) => {
    const first = () => page.getByLabel("first", { exact: true });
    const second = () => page.getByLabel("second", { exact: true });
    const tell = (what: string) => context.request.get(`${server.url}/${what}`);
    const saved = async () => (await (await tell("saved")).json()) as unknown[];
    const notice = (text: string) => page.locator("[data-sonner-toast]").getByText(text);
    const MAYBE = "Your session may have ended";
    const COME_BACK = "Sign in again in another tab and come back to save";
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const save = () => button("Save first").click();
    /** The page with two texts, and its notice. */
    const ends = async (way = "load") => {
      await first().fill("mine");
      await second().fill("mine too");
      await tell(`session/${way}`);
      await notice(MAYBE).waitFor();
    };
    const keepsBoth = async () => {
      expect([await first().inputValue(), await second().inputValue()]).toEqual([
        "mine",
        "mine too",
      ]);
      expect([at(), await heading(), await neverReloaded()]).toEqual([
        `${base}/guarded`,
        "Guarded page",
        true,
      ]);
      expect(questions).toEqual([]);
      expect(errors).toEqual([]);
    };
    let questions: string[];

    beforeEach(async () => {
      await tell("session/new");
      await start(`${server.url}${base}/guarded`);
      questions = [];
      page.on("dialog", (dialog) => {
        questions.push(dialog.type());
        void dialog.accept();
      });
    });
    afterEach(async () => {
      await tell("answer-saves");
      await tell("session/new");
    });

    it.each(["redirect", "load", "html"])(
      "keeps the text, and says it once, by a %s",
      async (way) => {
        await ends(way);
        await notice(COME_BACK).waitFor();
        await page.waitForTimeout(700);
        expect(await page.locator("[data-sonner-toast]").count()).toBe(1);
        await keepsBoth();
      },
    );

    it("changes the page by itself when the text is undone", async () => {
      await ends();
      await first().fill("");
      await second().fill("");
      await settles(heading, "Other page");
      expect(questions).toEqual([]);
    });

    it("signs in in another tab, and leaves with no second question", async () => {
      await ends();
      const [tab] = await Promise.all([
        context.waitForEvent("page"),
        button("Sign in in another tab").click(),
      ]);
      await settles(() => new URL(tab.url()).pathname, `${base}/other`);
      await tab.close();
      await keepsBoth();
      await button("Leave this page").click();
      await settles(heading, "Other page");
      expect(at()).toBe(`${base}/other`);
      expect(questions).toEqual([]);
    });

    it("is announced, and its buttons are reached by the keyboard", async () => {
      await ends();
      expect(await page.locator("[aria-live=polite]").getByText(MAYBE).count()).toBe(1);
      const focused = () => page.evaluate(() => document.activeElement?.textContent ?? "");
      const reached: string[] = [];
      // Safari on a Mac reaches a button only with the Option key, on every site.
      const tab = engine === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
      for (let n = 0; n < 60 && !reached.includes("Leave this page"); n += 1) {
        await page.keyboard.press(tab);
        reached.push(await focused());
      }
      expect(reached.slice(-2)).toEqual(["Sign in in another tab", "Leave this page"]);
    });

    it("saves for the same person, with the new token, and keeps the other text", async () => {
      await ends();
      await tell("person/1");
      await save();
      await settles(saved, [{ title: "mine", person: "1" }]);
      await notice(MAYBE).waitFor({ state: "detached" });
      // The form that was saved takes what the server has, which here is nothing.
      await settles(() => first().inputValue(), "");
      expect(await second().inputValue()).toBe("mine too");
      expect([at(), await neverReloaded(), questions, errors]).toEqual([
        `${base}/guarded`,
        true,
        [],
        [],
      ]);
    });

    it("saves once when the check is slow and the person asks twice", async () => {
      await ends();
      await tell("person/1");
      await tell("check/slow");
      await page.evaluate(() => {
        const [form] = document.querySelectorAll("form");
        form!.requestSubmit();
        setTimeout(() => form!.requestSubmit(), 100);
      });
      await page.waitForTimeout(400);
      expect(await saved()).toEqual([]);
      await keepsBoth();
      await tell("check/good");
      await tell("answer-saves");
      await settles(saved, [{ title: "mine", person: "1" }]);
      await page.waitForTimeout(300);
      expect(await saved()).toHaveLength(1);
      expect(await second().inputValue()).toBe("mine too");
    });

    it("does not save for another person, and never shows who it is", async () => {
      await ends();
      await tell("person/2");
      // The table updates by itself, and would bring what is of the other person.
      await log();
      await page.waitForTimeout(700);
      expect(await log()).toEqual([]);
      await save();
      await notice("Another person signed in on this browser").waitFor();
      // What does not pass by the form, as the action of a row.
      await page.evaluate(
        (to) => window.router.post(to, { title: "direct" }, { only: ["contract"] }),
        `${base}/save-guarded`,
      );
      await page.waitForTimeout(700);
      expect(await saved()).toEqual([]);
      const shown = await page.locator("body").innerText();
      expect(shown).toContain("row of 1");
      expect(shown).not.toContain("row of 2");
      // Nor to what the components read of the page.
      expect(await page.evaluate(() => window.person)).toBe("Person 1");
      await keepsBoth();

      await tell("person/1");
      await save();
      await settles(saved, [{ title: "mine", person: "1" }]);
      // And the table goes on.
      await log();
      await settles(async () => (await log()).some(({ only }) => only === "contract"), true);
    });

    it("asks nothing outside the connector either, until the notice goes away", async () => {
      const search = async (text: string) => {
        const field = page.getByLabel("who", { exact: true });
        await field.click();
        await field.fill(text);
      };
      const asked = async () =>
        (await log())
          .map(({ path }) => path.replace(/^\/.\/|\?.*/g, ""))
          .filter((one) => one === "people" || one === "panel");
      // By the keyboard: the notice may be over the row.
      const opensRow = () => button("Open").first().press("Enter");

      const isShown = async () => /(result|panel) of/.test(await page.locator("body").innerText());

      // This one is on its way when the notice comes, with the list open.
      await first().fill("mine");
      await second().fill("mine too");
      await search("slow");
      await settles(asked, ["people"]);
      await tell("session/load");
      await notice(MAYBE).waitFor();
      await tell("person/2");
      await tell("answer-saves");
      await page.waitForTimeout(400);
      expect(await isShown()).toBe(false);

      await search("a");
      await opensRow();
      await page.waitForTimeout(900);
      expect(await asked()).toEqual([]);
      expect(await isShown()).toBe(false);
      // Neither one is waiting for what does not come.
      expect(await page.locator(".animate-spin").count()).toBe(0);
      await keepsBoth();

      await page.keyboard.press("Escape");
      await tell("person/1");
      await save();
      await settles(saved, [{ title: "mine", person: "1" }]);
      await notice(MAYBE).waitFor({ state: "detached" });
      await search("b");
      await seen("result of 1");
      await page.keyboard.press("Escape");
      await opensRow();
      await seen("panel of 1");
      expect(errors).toEqual([]);
    });

    it("does not save when nobody is signed in where somebody was", async () => {
      await ends();
      await tell("person/none");
      await save();
      await notice("Your session ended, and saving no longer works").waitFor();
      expect(await saved()).toEqual([]);
      await keepsBoth();
    });

    it("does not save while the session is still over, and the notice stays", async () => {
      await ends();
      await save();
      await settles(() => button("Save first").isEnabled(), true);
      await notice(COME_BACK).waitFor();
      expect(await saved()).toEqual([]);
      await keepsBoth();
    });

    it("only offers to copy when who is signed in could not be asked", async () => {
      await ends();
      await tell("person/1");
      await tell("check/broken");
      await save();
      await notice(COME_BACK).waitFor({ state: "detached" });
      await notice(MAYBE).waitFor();
      expect(await button("Sign in in another tab").count()).toBe(0);
      expect(await saved()).toEqual([]);
      await keepsBoth();

      await tell("check/good");
      await save();
      await settles(saved, [{ title: "mine", person: "1" }]);
    });

    it("only offers to copy on a site that never says who is signed in", async () => {
      await tell("person/absent");
      await start(`${server.url}${base}/guarded`);
      await ends();
      expect(await notice(COME_BACK).count()).toBe(0);
      await tell("session/on");
      await save();
      await page.waitForTimeout(300);
      expect(await saved()).toEqual([]);
      await keepsBoth();
    });

    it("shows nothing when the same person signed in again before the page asked", async () => {
      await page.route("**/guarded", (route) => route.abort());
      await first().fill("mine");
      await tell("session/load");
      await tell("person/1");
      await page.unroute("**/guarded");
      await page.waitForTimeout(700);
      expect(await notice(MAYBE).count()).toBe(0);
      expect(await first().inputValue()).toBe("mine");
    });

    it("stays with the notice when it is the save that the session refused", async () => {
      await page.route("**/guarded", (route) => route.abort());
      await first().fill("mine");
      await second().fill("mine too");
      await tell("session/html");
      await save();
      await notice(MAYBE).waitFor();
      await settles(() => button("Save first").isEnabled(), true);
      // Of the requests that this test stopped.
      errors.length = 0;
      await keepsBoth();
    });

    it("leaves by itself only when the site gave it a time", async () => {
      await start(`${server.url}${base}/guarded?leaveAfter=0.03`);
      await ends();
      const began = Date.now();
      await settles(heading, "Other page");
      expect(Date.now() - began).toBeGreaterThan(1000);
      expect(questions).toEqual([]);
    });
  });

  it("with fetch, does not follow the server to another site", async () => {
    await start(`${server.url}/f/other`);
    other.asked.length = 0;
    await link("Away").click();
    await page.locator("[data-sonner-toast]").first().waitFor();
    expect(other.asked).toEqual([]);
    expect(await heading()).toBe("Other page");
  });

  it("with Inertia, a link that was loaded on hover opens with no other request", async () => {
    await start(`${server.url}/i`);
    await seen("ARRIVED-LATE");
    await log();
    await link("Other").hover();
    // The link list does not ask for it; the sidebar does, the same way.
    await page.evaluate(() => window.transport.prefetch?.("/i/other"));
    await settles(async () => (await log()).length, 1);
    await link("Other").click();
    await settles(heading, "Other page");
    expect(await log()).toEqual([]);
    expect(errors).toEqual([]);
  });

  it("with Inertia, says how much of a file was sent", async () => {
    await start(`${server.url}/i/new`);
    const progress = await page.evaluate(
      () =>
        new Promise<(number | undefined)[]>((resolve) => {
          const seen: (number | undefined)[] = [];
          window.router.post(
            "/i/save",
            { title: "good", paper: new File([new Uint8Array(3_000_000)], "big.bin") },
            {
              onProgress: (event) => void seen.push(event?.percentage),
              onFinish: () => resolve(seen),
            },
          );
        }),
    );
    expect(progress.at(-1)).toBe(100);
    expect(errors).toEqual([]);
  });

  it("opens the example, refuses an empty task and shows the new one in the table", async () => {
    const example = await serve(
      path.resolve(import.meta.dirname, "../../examples/fetch-transport"),
      [pages()],
    );
    try {
      await start(example.url);
      await page.getByRole("cell", { name: "Write the guide" }).waitFor();
      await page.getByRole("link", { name: "New task" }).click();
      await settles(heading, "New task");
      await page.getByLabel("Owner").fill("Caio");
      await page.getByRole("button", { name: "Save" }).click();
      await settles(at, "/new");
      expect(await page.getByLabel("Owner").inputValue()).toBe("Caio");
      await page.getByLabel("Title").fill("Close the month");
      await page.getByRole("button", { name: "Save" }).click();
      await page.getByRole("cell", { name: "Close the month" }).waitFor();
      expect(at()).toBe("/");
      expect(await neverReloaded()).toBe(true);
      expect(errors).toEqual([]);
    } finally {
      await example.close();
    }
  });
});
