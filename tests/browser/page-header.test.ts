// @vitest-environment node
/**
 * The header of a page on a phone: a title and a subtitle that do not fit are
 * cut with an ellipsis, the page does not scroll sideways, and each whole text
 * is in a tooltip. Only a browser lays a line out, so jsdom cannot say this.
 *
 * A missing engine is skipped on a developer's machine and fails in CI.
 */
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserType,
  type Page,
} from "playwright-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { serve } from "./app/server";

const ENGINES: ReadonlyArray<readonly [string, BrowserType]> = [
  ["chromium", chromium],
  ["firefox", firefox],
  ["webkit", webkit],
];

const WIDTH = 360;

let server: Awaited<ReturnType<typeof serve>>;
beforeAll(async () => {
  server = await serve();
}, 60_000);
afterAll(async () => server.close());

describe.each(ENGINES)("the header of a page on a phone, in %s", (_, type) => {
  let browser: Browser | null = null;
  let page: Page;

  beforeAll(async () => {
    try {
      browser = await type.launch();
    } catch (error) {
      if (process.env.CI) throw error;
    }
  }, 60_000);
  afterAll(async () => browser?.close());

  // A page for each test: a tooltip of the one before would still be open.
  beforeEach(async () => {
    if (!browser) return;
    await page?.close();
    page = await browser.newPage({ viewport: { width: WIDTH, height: 800 } });
    await page.goto(`${server.url}/i/long`, { waitUntil: "domcontentloaded" });
    await page.locator("h1").first().waitFor();
  });

  it("does not scroll sideways", async (ctx) => {
    if (!browser) return ctx.skip();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(WIDTH);
  });

  it.for(["page-title", "page-subtitle"])("cuts the %s and can still say it", async (slot, ctx) => {
    if (!browser) return ctx.skip();
    const line = page.locator(`[data-slot="${slot}"]`);
    const box = await line.evaluate((el) => ({
      right: el.getBoundingClientRect().right,
      cut: el.scrollWidth > el.clientWidth,
      ellipsis: getComputedStyle(el).textOverflow,
    }));
    expect(box).toMatchObject({ cut: true, ellipsis: "ellipsis" });
    expect(box.right).toBeLessThanOrEqual(WIDTH);

    await line.hover({ position: { x: 5, y: 5 } });
    const whole = (await line.textContent())!;
    await expect
      .poll(() => page.locator('[data-slot="tooltip-content"]').allTextContents(), {
        timeout: 8000,
      })
      .toEqual([expect.stringContaining(whole)]);
  });
});
