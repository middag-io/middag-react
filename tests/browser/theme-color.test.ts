// @vitest-environment node
/**
 * The colors of a theme and of the brand, read from the stylesheet that is
 * published: the lib build, plain and through the isolate pass of a host build,
 * in three engines. A color is read from a painted pixel, with every background
 * under it, never from its text.
 *
 * A missing engine skips locally and fails in CI.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium, firefox, webkit, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { isolateCss } from "../../src/build/vite-plugin-css-isolate";
import { Badge } from "../../src/primitives/reui/badge";
import { Button } from "../../src/primitives/reui/button";
import { Calendar } from "../../src/primitives/reui/calendar";

const ROOT = path.resolve(__dirname, "../..");
const THEMES = ["classic", "middag"] as const;
const MODES = ["light", "dark"] as const;
const STATUS = ["success", "warning", "destructive", "info"] as const;
const BRANDS = ["#ffd500", "#8b1a1a", "#0f6cbf", "#767676", "#000000", "#ffffff"];

const themeCss = (name: string) =>
  readFileSync(path.join(ROOT, `src/base/theme/themes/${name}.css`), "utf8");

let published = "";
beforeAll(() => {
  const dir = mkdtempSync(path.join(tmpdir(), "middag-lib-"));
  try {
    execFileSync(
      process.execPath,
      [path.join(ROOT, "node_modules/vite/bin/vite.js"), "build", "--bypass-lock", "--outDir", dir],
      // Vitest sets NODE_ENV=test, and the published build is a production one.
      { cwd: ROOT, stdio: "pipe", env: { ...process.env, NODE_ENV: "production" } },
    );
    published = readFileSync(path.join(dir, "middag-react.css"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 120_000);

const month = new Date(2026, 5, 1);
const day = (n: number) => new Date(2026, 5, n);
const CONTENT = [
  renderToStaticMarkup(createElement(Button, { id: "button" }, "Save")),
  renderToStaticMarkup(createElement(Button, { id: "danger", variant: "destructive" }, "Delete")),
  renderToStaticMarkup(createElement(Button, { id: "outline", variant: "outline" }, "Cancel")),
  renderToStaticMarkup(createElement(Badge, { id: "primary" }, "New")),
  ...STATUS.map((s) => renderToStaticMarkup(createElement(Badge, { id: s, variant: s }, s))),
  `<div id="single">${renderToStaticMarkup(
    createElement(Calendar, { mode: "single", month, selected: day(10) }),
  )}</div>`,
  `<div id="range">${renderToStaticMarkup(
    createElement(Calendar, { mode: "range", month, selected: { from: day(9), to: day(11) } }),
  )}</div>`,
  // The bar of a table with rows selected: its buttons are a tint over the brand.
  `<div class="bg-primary text-primary-foreground"><button id="bulk" class="${bulkButtonClass()}">Archive</button></div>`,
].join("");

/** The classes of the bulk action button, from the component itself. */
function bulkButtonClass(): string {
  const source = readFileSync(path.join(ROOT, "src/base/partials/DataTable/index.tsx"), "utf8");
  const found = /className="([^"]*--_primary-away[^"]*)"/.exec(source);
  if (!found) throw new Error("no bulk action button in the DataTable");
  return found[1];
}

const SELECTED = {
  day: "#single [data-selected-single=true]",
  start: "#range [data-range-start=true]",
  end: "#range [data-range-end=true]",
};

interface Setup {
  theme?: (typeof THEMES)[number];
  on?: "body" | "root";
  dark?: boolean;
  /** Where dark mode is marked. The library marks the two. */
  mark?: "both" | "html class" | "html attribute" | "root attribute";
  isolated?: boolean;
  sheets?: string[];
  css?: string;
}

describe.each([
  ["chromium", chromium],
  ["firefox", firefox],
  ["webkit", webkit],
] as const)("published colors in %s", (name, engine) => {
  let browser: Browser | null = null;
  let page: Page;

  beforeAll(async () => {
    try {
      browser = await engine.launch();
    } catch (error) {
      if (process.env.CI) throw error;
      console.warn(`theme-color: ${name} not found, suite skipped`);
      return;
    }
    page = await browser.newPage();
  }, 60_000);
  afterAll(() => browser?.close());

  const sheetsOf = (isolated = false) =>
    [published, ...THEMES.map(themeCss)].map((css) =>
      isolated ? isolateCss(css, { scope: "test" }).css : css,
    );

  async function open(setup: Setup = {}): Promise<void> {
    const sheets = [...(setup.sheets ?? sheetsOf(setup.isolated)), setup.css ?? ""];
    await page.setContent(
      `<!doctype html><html><head>${sheets.map((css) => `<style>${css}</style>`).join("")}
       <style id="brand"></style></head><body>
       <div class="middag-root" data-middag-scope="test"><div class="bg-background">${CONTENT}</div></div>
       </body></html>`,
    );
    await change(setup);
  }

  /** Changes the open page, the way a switch of theme or of mode does. */
  async function change({ theme, on = "body", dark, mark = "both" }: Setup): Promise<void> {
    await page.evaluate(
      ([cls, place, isDark, where]) => {
        const html = document.documentElement;
        const root = document.querySelector(".middag-root")!;
        root.className = "middag-root";
        document.body.className = "";
        if (cls) (place === "body" ? document.body : root).classList.add(cls);
        html.classList.toggle("dark", isDark && (where === "both" || where === "html class"));
        html.toggleAttribute("data-theme", false);
        root.toggleAttribute("data-theme", false);
        if (where === "html attribute") html.setAttribute("data-theme", isDark ? "dark" : "light");
        if (where === "both" || where === "root attribute")
          root.setAttribute("data-theme", isDark ? "dark" : "light");
      },
      [theme ? `theme-${theme}` : "", on, !!dark, mark] as const,
    );
  }

  const brand = (css: string) =>
    page.evaluate((text) => {
      document.getElementById("brand")!.textContent = text;
    }, css);

  /** The painted fill and text of an element, and the contrast between them. */
  function look(selector: string): Promise<{ fill: string; text: string; ratio: number }> {
    return page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`no element for ${sel}`);
      // To the end of every transition: halfway it has another color.
      void getComputedStyle(el).color;
      for (let i = 0; i < 5; i++) document.getAnimations().forEach((a) => a.finish());
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1;
      const pen = canvas.getContext("2d", { willReadFrequently: true })!;
      const paint = (colors: string[]) => {
        for (const color of ["#fff", ...colors]) {
          pen.fillStyle = color;
          pen.fillRect(0, 0, 1, 1);
        }
        return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) =>
          (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const backs: string[] = [];
      for (let node: Element | null = el; node; node = node.parentElement)
        backs.unshift(getComputedStyle(node).backgroundColor);
      const fill = paint(backs);
      const text = paint([...backs, getComputedStyle(el).color]);
      const [low, high] = [luminance(fill), luminance(text)].sort((a, b) => a - b);
      return { fill: fill.join(), text: text.join(), ratio: (high + 0.05) / (low + 0.05) };
    }, selector);
  }

  /** Under the mouse, or with the focus of the keyboard. */
  async function lookIn(state: "rest" | "hover" | "focus", selector: string) {
    await page.mouse.move(0, 0);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    if (state === "hover") await page.hover(selector);
    if (state === "focus") await page.focus(selector);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(done)));
    return look(selector);
  }

  const token = (property: string) =>
    page.evaluate(
      (p) => getComputedStyle(document.querySelector("#button")!).getPropertyValue(p).trim(),
      property,
    );

  describe("a theme in dark mode", () => {
    const PRIMARY = {
      classic: { light: "oklch(0.21 0.034 264.06)", dark: "oklch(0.6 0.06 264.06)" },
      middag: { light: "oklch(0.49 0.116 208.41)", dark: "#04c4d9" },
    };

    it("has its own colors and readable badges, with the class on the body or on the root", async (ctx) => {
      if (!browser) return ctx.skip();
      const wrong: string[] = [];
      for (const isolated of [false, true]) {
        await open({ isolated });
        for (const theme of THEMES)
          for (const on of ["body", "root"] as const)
            for (const mark of ["both", "html class", "html attribute", "root attribute"] as const)
              for (const mode of MODES) {
                await change({ theme, on, mark, dark: mode === "dark" });
                const where = `${theme} on ${on}, ${mode} by ${mark}, isolated ${isolated}`;
                const primary = await token("--primary");
                if (primary !== PRIMARY[theme][mode]) wrong.push(`${where}: ${primary}`);
                for (const status of STATUS) {
                  const { ratio } = await look(`#${status}`);
                  if (ratio < 4.5) wrong.push(`${where}: ${status} ${ratio.toFixed(2)}`);
                }
              }
      }
      expect(wrong).toEqual([]);
    });

    it("reads the solid status badges with no theme class", async (ctx) => {
      if (!browser) return ctx.skip();
      for (const isolated of [false, true]) {
        await open({ isolated });
        for (const dark of [false, true]) {
          await change({ dark });
          for (const status of STATUS)
            expect((await look(`#${status}`)).ratio, `${status} ${dark}`).toBeGreaterThanOrEqual(
              4.5,
            );
        }
      }
    });

    it("keeps a token that the page sets on the root, in the two modes", async (ctx) => {
      if (!browser) return ctx.skip();
      await open({ theme: "middag", css: ".middag-root { --primary: rgb(1, 2, 3); }" });
      expect(await token("--primary")).toBe("rgb(1, 2, 3)");
      await change({ theme: "middag", dark: true });
      expect(await token("--primary")).toBe("rgb(1, 2, 3)");
    });
  });

  describe("the text on the brand color", () => {
    const places = ["#button", "#primary", "#bulk", ...Object.values(SELECTED)];

    it("is readable with any brand, at rest, on hover and with focus", async (ctx) => {
      if (!browser) return ctx.skip();
      const low: string[] = [];
      for (const isolated of [false, true]) {
        await open({ isolated });
        for (const color of BRANDS) {
          // After the page is open: the same color as before it.
          await brand(`:root { --middag-brand: ${color}; }`);
          for (const theme of THEMES)
            for (const mode of MODES) {
              await change({ theme, on: "root", dark: mode === "dark" });
              const check = (what: string, { ratio }: { ratio: number }) => {
                if (ratio < 4.5)
                  low.push(
                    `${theme} ${mode} ${color} ${what} isolated ${isolated}: ${ratio.toFixed(2)}`,
                  );
              };
              await lookIn("rest", "#button");
              for (const place of places) {
                // This theme ignores the brand here, and its own bar is not the brand's.
                if (theme === "middag" && mode === "light" && place === "#bulk") continue;
                check(place, await look(place));
              }
              for (const state of ["hover", "focus"] as const)
                for (const place of theme === "middag" && mode === "light"
                  ? ["#button"]
                  : ["#button", "#bulk"])
                  check(`${place} ${state}`, await lookIn(state, place));
            }
        }
      }
      expect(low).toEqual([]);
    }, 90_000);

    it("does not change with no brand", async (ctx) => {
      if (!browser) return ctx.skip();
      await open();
      const colors: Record<string, string[]> = {};
      for (const theme of THEMES)
        for (const mode of MODES) {
          await change({ theme, on: "root", dark: mode === "dark" });
          const seen = [];
          for (const [state, place] of [
            ["rest", "#button"],
            ["hover", "#button"],
            ["rest", "#bulk"],
            ["hover", "#bulk"],
            ["rest", "#danger"],
            ["hover", "#danger"],
            ["rest", "#outline"],
          ] as const) {
            const { fill, text } = await lookIn(state, place);
            seen.push(`${fill} / ${text}`);
          }
          colors[`${theme} ${mode}`] = seen;
        }
      expect(near(colors, TODAY)).toEqual([]);
    });

    it("gives way to the color of the page, and the hover follows it", async (ctx) => {
      if (!browser) return ctx.skip();
      for (const isolated of [false, true]) {
        await open({ theme: "classic", on: "root", isolated });
        for (const where of [":root", "html .middag-root[data-middag-scope]"]) {
          for (const [text, lighter] of [
            ["rgb(255, 255, 255)", false],
            ["rgb(0, 0, 0)", true],
          ] as const) {
            await brand(
              `${where} { --middag-brand: #767676; --middag-brand-foreground: ${text}; }`,
            );
            const rest = await lookIn("rest", "#button");
            const hover = await lookIn("hover", "#button");
            expect(rest.fill).toBe("118,118,118");
            expect(`rgb(${rest.text.replaceAll(",", ", ")})`).toBe(text);
            expect(parseInt(hover.fill) > parseInt(rest.fill), `${where} ${text}`).toBe(lighter);
          }
        }
      }
    });

    it("is the same with the brand set before the page opens, on :root or on the root", async (ctx) => {
      if (!browser) return ctx.skip();
      for (const where of [":root", ".middag-root"]) {
        const css = `${where} { --middag-brand: #ffd500; }`;
        await open({ theme: "classic", css });
        const before = await lookIn("rest", "#button");
        await open({ theme: "classic" });
        await brand(css);
        expect(await lookIn("rest", "#button")).toEqual(before);
        expect(before).toMatchObject({ fill: "255,213,0", text: "0,0,0" });
      }
    });

    it("keeps two plugins with two brands apart", async (ctx) => {
      if (!browser) return ctx.skip();
      const css = ["one", "two"].map((scope) => isolateCss(published, { scope }).css);
      const root = (scope: string, color: string) =>
        `<div class="middag-root" data-middag-scope="${scope}" style="--middag-brand: ${color}">
         <b id="${scope}" class="bg-primary text-primary-foreground">x</b></div>`;
      await page.setContent(
        `<style>${css.join("</style><style>")}</style>${root("one", "#ffd500")}${root("two", "#8b1a1a")}`,
      );
      expect(await look("#one")).toMatchObject({ fill: "255,213,0", text: "0,0,0" });
      expect(await look("#two")).toMatchObject({ fill: "139,26,26", text: "255,255,255" });
    });

    it("stays on the theme's text where the browser cannot calculate", async (ctx) => {
      if (!browser) return ctx.skip();
      const condition = /color\(from white[^{]*\{/;
      expect(published).toMatch(condition);
      const old = published.replace(condition, "color:not-a-color){");
      await open({ theme: "classic", sheets: [old, themeCss("classic")] });
      await brand(":root { --middag-brand: #ffd500; }");
      expect((await look("#button")).text).toBe("248,248,248");
      await brand(":root { --middag-brand: #ffd500; --middag-brand-foreground: #102030; }");
      expect((await look("#button")).text).toBe("16,32,48");
    });
  });
});

/** Measured on 2.0.0-rc.7, before the text followed the brand: fill / text. */
const TODAY: Record<string, string[]> = {
  "classic light": [
    "16,24,40 / 248,248,248",
    "13,19,33 / 248,248,248",
    "39,46,60 / 248,248,248",
    "62,69,82 / 248,248,248",
    "219,0,20 / 255,255,255",
    "190,0,15 / 255,255,255",
    "252,252,252 / 0,0,0",
  ],
  "classic dark": [
    "110,128,165 / 2,3,6",
    "124,140,174 / 2,3,6",
    "98,115,149 / 2,3,6",
    "88,103,133 / 2,3,6",
    "151,25,29 / 255,255,255",
    "129,20,22 / 255,255,255",
    "34,34,38 / 0,0,0",
  ],
  "middag light": [
    "0,113,131 / 252,252,252",
    "0,97,113 / 252,252,252",
    "26,127,143 / 252,252,252",
    "50,140,154 / 252,252,252",
    "201,70,60 / 255,255,255",
    "175,59,51 / 255,255,255",
    "252,252,254 / 0,0,0",
  ],
  "middag dark": [
    "4,196,217 / 0,44,52",
    "68,202,221 / 0,44,52",
    "4,180,200 / 0,44,52",
    "3,166,184 / 0,44,52",
    "149,68,64 / 255,255,255",
    "126,57,54 / 255,255,255",
    "22,24,36 / 0,0,0",
  ],
};

/** The differences of more than two steps in a channel: engines round apart. */
function near(seen: Record<string, string[]>, expected: Record<string, string[]>): string[] {
  const numbers = (s = "") => (s.match(/\d+/g) ?? []).map(Number);
  return Object.entries(seen).flatMap(([key, values]) =>
    values.flatMap((value, i) => {
      const want = numbers(expected[key]?.[i]);
      const same = want.length === 6 && numbers(value).every((n, j) => Math.abs(n - want[j]) <= 2);
      return same ? [] : [`${key} ${i}: ${value}, and not ${expected[key]?.[i]}`];
    }),
  );
}
