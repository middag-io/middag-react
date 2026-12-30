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
import { serve } from "./app/server";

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

beforeAll(async () => {
  server = await serve();
}, 60_000);
afterAll(() => server.close());

describe.each(ENGINES)("in %s", (_engine, type) => {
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
  const asked = () => page.evaluate(() => window.asked);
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
      expect(await asked()).toEqual([]);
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

        await link("Other").click();
        await settles(asked, [`${base}/other`]);
        expect(at()).toBe(`${base}/new`);

        // Twice: the page that stayed must be able to ask again.
        for (const times of [2, 3]) {
          await page.evaluate(() => window.history.back());
          await settles(async () => (await asked()).length, times);
          await settles(at, `${base}/new`);
          expect(await title().inputValue()).toBe("my text");
          expect(await heading()).toBe("Form page");
        }

        await page.evaluate(() => {
          window.answer = true;
          window.history.back();
        });
        await settles(heading, "Other page");
        expect(at()).toBe(`${base}/other`);
        await page.evaluate(() => window.history.back());
        await settles(heading, "List page");
        expect(await neverReloaded()).toBe(true);
        expect(errors).toEqual([]);
      });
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
      // Inertia also rejects a promise of its own for the first one.
      expect(errors.filter((message) => !message.includes("Network error"))).toEqual([]);
    });

    it("polls, also when one answer never comes, and stops with the page", async () => {
      await start(`${server.url}${base}/poll`);
      await seen("tick 4");
      const parts = (await log()).filter((entry) => entry.only !== "");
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
