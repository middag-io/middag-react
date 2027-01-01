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
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium, firefox, webkit, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { DataTable } from "../../src/base/partials/DataTable";
import { registerDefaultCells } from "../../src/base/partials/DataTable/register-default-cells";
import { MarkdownContent } from "../../src/base/partials/MarkdownContent";
import { SlidingTabsList } from "../../src/base/partials/SlidingTabsList";
import { MIDDAGThemeProvider, registerTheme } from "../../src/base/theme/theme-context";
import { registerDefaultIcons } from "../../src/base/utils/register-default-icons";
import { isolateCss } from "../../src/build/vite-plugin-css-isolate";
import { I18nProvider } from "../../src/i18n/I18nProvider";
import { Badge } from "../../src/primitives/reui/badge";
import { Button } from "../../src/primitives/reui/button";
import { Calendar } from "../../src/primitives/reui/calendar";
import { Card } from "../../src/primitives/reui/card";
import { RadioGroup, RadioGroupItem } from "../../src/primitives/reui/radio-group";
import { Switch } from "../../src/primitives/reui/switch";
import { Tabs, TabsList, TabsTrigger } from "../../src/primitives/reui/tabs";

// There is no page around the components here.
vi.mock("../../src/lib/transport-react", async (original) => ({
  ...(await original<typeof import("../../src/lib/transport-react")>()),
  usePage: () => ({ url: "/", props: {} }),
}));
vi.mock("../../src/primitives/reui/sonner", () => ({ Toaster: () => null }));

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

registerDefaultIcons();
registerDefaultCells();
const TABS = "src/base/blocks/TabsBlock.tsx";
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
  `<div id="tabs" class="bg-card">${html(
    createElement(
      Tabs,
      { value: "a" },
      createElement(
        SlidingTabsList,
        { variant: "line" },
        ["a", "b"].map((value) =>
          createElement(
            TabsTrigger,
            {
              key: value,
              value,
              className: classIn(TABS, /(data-\[state=active\]:text-primary[^"]*)"/),
            },
            value,
          ),
        ),
      ),
    ),
  )}</div>`,
  // Where the line of the active tab is drawn: its place is measured in the browser.
  `<div class="bg-card"><i id="line" class="block h-0.5 w-8 ${classIn(TABS, /indicatorClassName=\{line \? "([^"]+)"/)}"></i></div>`,
  `<div id="table">${html(
    createElement(DataTable<Row>, {
      columns: [
        { key: "name", label: "Name", type: "link", href: "/people/{name}", sortable: true },
        { key: "state", label: "State", type: "rich_status" },
      ],
      rows: [
        { name: "Ada", state: { label: "Sent", tone: "success", icon: "check" } },
        { name: "Grace", state: { label: "Late", tone: "warning" } },
      ],
      rowKey: (row: Row) => row.name,
    }),
  )}</div>`,
  `<button id="density" class="bg-accent text-primary">=</button>`,
  `<button id="pinned" class="${classIn("src/primitives/reui/data-grid/data-grid-table.tsx", /isPinned && "([^"]+)"/)}">x</button>`,
  html(createElement(Badge, { id: "light", variant: "primary-light" }, "New")),
  html(createElement(Badge, { id: "badge-outline", variant: "primary-outline" }, "New")),
  html(createElement(Button, { id: "link-button", variant: "link" }, "More")),
  `<div id="markdown">${html(createElement(MarkdownContent, { content: "[A link](/x)" } as never))}</div>`,
  html(
    createElement(
      RadioGroup,
      { defaultValue: "a" },
      createElement(RadioGroupItem, { value: "a", id: "radio" }),
    ),
  ),
  html(createElement(Switch, { id: "switch", defaultChecked: true, "data-icons": "" } as never)),
  // The bar of a table with rows selected: its buttons are a tint over the brand.
  `<div class="bg-primary text-primary-foreground"><button id="bulk" class="${classIn("src/base/partials/DataTable/index.tsx", /className="([^"]*--_primary-away[^"]*)"/)}">Archive</button></div>`,
].join("");

interface Row {
  name: string;
  state: unknown;
}

function html(element: ReactElement): string {
  return renderToStaticMarkup(createElement(I18nProvider, null, element));
}

/** The classes of an element that only shows after a click, from its own source. */
function classIn(file: string, pattern: RegExp): string {
  const found = pattern.exec(readFileSync(path.join(ROOT, file), "utf8"));
  if (!found) throw new Error(`no ${pattern} in ${file}`);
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
              for (const place of places) check(place, await look(place));
              // The states only in the sheet of a host build: each one takes a real mouse.
              for (const state of isolated ? (["hover", "focus"] as const) : [])
                for (const place of ["#button", "#bulk"])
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

  describe("text and icons in the brand color", () => {
    const active = "#tabs [role=tab][data-state=active]";
    const link = "#table td a";
    const badges = new Set(["#light", "#badge-outline"]);
    const texts = [
      active,
      link,
      "#density",
      "#light",
      "#badge-outline",
      "#link-button",
      "#markdown a",
    ];

    it("is readable with any brand, at rest, on hover and with focus", async (ctx) => {
      if (!browser) return ctx.skip();
      const low: string[] = [];
      for (const isolated of [false, true]) {
        await open({ isolated });
        for (const color of BRANDS) {
          await brand(`:root { --middag-brand: ${color}; }`);
          for (const theme of THEMES)
            for (const mode of MODES) {
              await change({ theme, on: "root", dark: mode === "dark" });
              const check = (what: string, ratio: number, min: number) => {
                if (ratio < min)
                  low.push(
                    `${theme} ${mode} ${color} ${what} isolated ${isolated}: ${ratio.toFixed(2)}`,
                  );
              };
              await lookIn("rest", "#button");
              for (const text of texts) check(text, (await look(text)).ratio, 4.5);
              // The states only in the sheet of a host build: each one takes a real mouse.
              for (const state of isolated ? (["hover", "focus"] as const) : [])
                for (const text of [active, link])
                  check(`${text} ${state}`, (await lookIn(state, text)).ratio, 4.5);
              // Lines and icons.
              check("line", await fillRatio("#line"), 3);
              check("radio", await fillRatio("#radio svg", "fill"), 3);
              check("pinned hover", (await lookIn("hover", "#pinned")).ratio, 3);
              check("switch", await switchRatio(), 3);
            }
        }
      }
      expect(low).toEqual([]);
    }, 120_000);

    it("does not change with no brand", async (ctx) => {
      if (!browser) return ctx.skip();
      await open();
      const wrong: string[] = [];
      for (const theme of THEMES)
        for (const mode of MODES) {
          await change({ theme, on: "root", dark: mode === "dark" });
          await lookIn("rest", "#button");
          const primary = await token("--primary");
          for (const text of [...texts, "#radio"]) {
            const color = await page.evaluate(
              ([sel, value]) => {
                const probe = document.createElement("i");
                probe.style.color = value;
                document.body.append(probe);
                const want = getComputedStyle(probe).color;
                probe.remove();
                const el = document.querySelector(sel)!;
                document.getAnimations().forEach((a) => a.finish());
                return [getComputedStyle(el).color, want];
              },
              [text, primary] as const,
            );
            // In dark mode the active tab is neutral, as it was, and the badges
            // have a rule and a test of their own.
            if (mode === "dark" && (text === active || badges.has(text))) continue;
            if (color[0] !== color[1]) wrong.push(`${theme} ${mode} ${text}: ${color.join(" ")}`);
          }
        }
      expect(wrong).toEqual([]);
    });

    it("leaves the link of a table with no underline at rest", async (ctx) => {
      if (!browser) return ctx.skip();
      await open({ theme: "classic" });
      await lookIn("rest", "#button");
      const line = () =>
        page.evaluate(
          (sel) => getComputedStyle(document.querySelector(sel)!).textDecorationLine,
          link,
        );
      expect(await line()).toBe("none");
      await page.hover(link);
      expect(await line()).toBe("underline");
    });

    /** The contrast of a shape, drawn with its background or its fill, over what is behind it. */
    function fillRatio(selector: string, property = "backgroundColor"): Promise<number> {
      return page
        .evaluate(
          ([sel, prop]) => {
            const el = document.querySelector(sel)!;
            document.getAnimations().forEach((a) => a.finish());
            const probe = document.createElement("i");
            probe.id = "probe";
            const color = getComputedStyle(el)[prop as "fill"];
            probe.style.setProperty("color", color, "important");
            document.getElementById("probe")?.remove();
            el.parentElement!.append(probe);
          },
          [selector, property] as const,
        )
        .then(() => look("#probe"))
        .then(({ ratio }) => ratio);
    }

    /** The check of the switch over the thumb. */
    async function switchRatio(): Promise<number> {
      await page.evaluate(() => {
        const thumb = document.querySelector("#switch [data-slot=switch-thumb]")!;
        const probe = document.createElement("i");
        probe.id = "probe";
        probe.style.setProperty(
          "color",
          getComputedStyle(thumb, "::before").backgroundColor,
          "important",
        );
        document.getElementById("probe")?.remove();
        thumb.append(probe);
      });
      return (await look("#probe")).ratio;
    }
  });

  it("reads a tab in a pill, and keeps the border of a card only where it is needed", async (ctx) => {
    if (!browser) return ctx.skip();
    registerTheme({ id: "round", tabs: { variant: "pill" }, card: { bordered: false } });
    const markup = html(
      createElement(
        MIDDAGThemeProvider,
        { theme: "round", children: null },
        createElement(
          Tabs,
          { key: "tabs", defaultValue: "a" },
          createElement(
            TabsList,
            null,
            createElement(TabsTrigger, { value: "a", id: "pill-on" }, "On"),
            createElement(TabsTrigger, { value: "b", id: "pill-off" }, "Off"),
          ),
        ),
        createElement(Card, { key: "card", id: "flat-card" }, "Card"),
        createElement(Card, { key: "own", id: "own-border", className: "border-destructive" }, "x"),
        createElement("i", {
          key: "want",
          id: "want-border",
          className: "border border-destructive",
        }),
      ),
    );
    await open({ isolated: true });
    await page.evaluate((added) => {
      document.querySelector(".middag-root > div")!.insertAdjacentHTML("beforeend", added);
    }, markup);
    const wrong: string[] = [];
    for (const theme of THEMES)
      for (const dark of [false, true]) {
        await change({ theme, on: "root", dark });
        const where = `${theme} ${dark ? "dark" : "light"}`;
        for (const state of ["rest", "hover"] as const)
          for (const tab of ["#pill-on", "#pill-off"]) {
            const { ratio } = await lookIn(state, tab);
            if (ratio < 4.5) wrong.push(`${where} ${tab} ${state}: ${ratio.toFixed(2)}`);
          }
        const seen = await page.evaluate(() => {
          const card = getComputedStyle(document.getElementById("flat-card")!);
          const tab = document.getElementById("pill-on")!.getBoundingClientRect();
          return {
            border: card.borderTopColor,
            width: card.borderTopWidth,
            touch: tab.height >= 24,
            own: ["own-border", "want-border"].map(
              (id) => getComputedStyle(document.getElementById(id)!).borderTopColor,
            ),
          };
        });
        const clear = /^(transparent|rgba\(.*, 0\))$/.test(seen.border);
        const own = seen.own[0] === seen.own[1];
        if (clear === dark || seen.width !== "1px" || !seen.touch || !own)
          wrong.push(`${where} ${JSON.stringify(seen)}`);
      }
    expect(wrong).toEqual([]);
  });

  it("reads the pills, the text and the links of a table with stripes", async (ctx) => {
    if (!browser) return ctx.skip();
    registerTheme({
      id: "striped",
      badge: { variant: "outline", rounded: false },
      table: { stripedRows: true },
    });
    const tones = ["success", "warning", "danger", "info", "neutral"];
    const rows = tones.flatMap((tone) => [`odd-${tone}`, `even-${tone}`]);
    const markup = html(
      createElement(
        MIDDAGThemeProvider,
        { theme: "striped", children: null },
        createElement(DataTable<Row>, {
          columns: [
            { key: "name", label: "Name", type: "link", href: "/people/{name}" },
            { key: "state", label: "State", type: "rich_status" },
          ],
          rows: rows.map((name) => ({ name, state: { label: name, tone: name.split("-")[1] } })),
          rowKey: (row: Row) => row.name,
        }),
      ),
    );
    await open({ isolated: true });
    await page.evaluate((added) => {
      document.querySelector(".middag-root > div")!.insertAdjacentHTML("beforeend", added);
    }, `<div id="striped" class="bg-card text-foreground">${markup}</div>`);
    const wrong: string[] = [];
    for (const theme of THEMES)
      for (const dark of [false, true]) {
        await change({ theme, on: "root", dark });
        const where = `${theme} ${dark ? "dark" : "light"}`;
        const row = (n: number) => `#striped tbody tr:nth-child(${n})`;
        const [odd, even] = [await lookIn("rest", row(1)), await lookIn("rest", row(2))];
        if (odd.fill === even.fill) wrong.push(`${where}: no stripe`);
        const colors = new Set<string>();
        for (const n of [1, 3, 5, 7, 9]) colors.add((await look(`${row(n)} span.border`)).text);
        if (colors.size !== tones.length) wrong.push(`${where}: ${colors.size} colors of state`);
        for (const [index, name] of rows.entries())
          for (const part of ["a", "span.border"]) {
            const { ratio } = await lookIn(
              index === 1 && part === "a" ? "hover" : "rest",
              `${row(index + 1)} ${part}`,
            );
            if (ratio < 4.5) wrong.push(`${where} ${name} ${part}: ${ratio.toFixed(2)}`);
          }
      }
    expect(wrong).toEqual([]);
  });

  it("reads a badge in the primary color in dark mode, with any theme and with none", async (ctx) => {
    if (!browser) return ctx.skip();
    registerTheme({ id: "plain", badge: { variant: "outline" } });
    const badge = createElement(Badge, { id: "themed" }, "New");
    const markup = html(createElement(MIDDAGThemeProvider, { theme: "plain", children: badge }));
    const wrong: string[] = [];
    for (const isolated of [false, true]) {
      await open({ isolated });
      await page.evaluate((added) => {
        document.querySelector(".middag-root > div")!.insertAdjacentHTML("beforeend", added);
      }, markup);
      for (const mark of ["both", "html class", "html attribute", "root attribute"] as const)
        for (const on of ["body", "root"] as const)
          for (const theme of ["", "theme-classic", "theme-middag", "theme-plain"]) {
            await change({ dark: true, mark });
            await page.evaluate(
              ([name, place]) => {
                const root = document.querySelector(".middag-root")!;
                if (name) (place === "body" ? document.body : root).classList.add(name);
              },
              [theme, on],
            );
            for (const id of ["#themed", "#light", "#badge-outline"]) {
              const { ratio, text } = await look(id);
              const where = `${isolated ? "isolated" : "plain"} ${mark} ${theme || "none"} ${on} ${id}`;
              if (ratio < 4.5) wrong.push(`${where}: ${ratio.toFixed(2)}`);
              // The cyan of middag reads as it is.
              if (theme === "theme-middag" && text !== "4,196,217") wrong.push(`${where}: ${text}`);
            }
          }
    }
    expect(wrong).toEqual([]);
  });

  it("leaves the host alone when its class has theme- in it, and follows a registered theme", async (ctx) => {
    if (!browser) return ctx.skip();
    const host = `
      :root { --color-primary: rgb(200, 0, 100); --color-background: rgb(250, 240, 230);
        --radius-small: 1px; --elevation-default: 1px 1px red; --highlight-1-text: red; }
      body { background: var(--color-background); }
      #host { background: var(--color-primary); color: #fff; }`;
    const ocean = `
      .theme-ocean { --primary: rgb(10, 90, 60); --radius: 20px; --highlight-1: rgb(10, 90, 60); }
      :root.dark .theme-ocean, [data-theme="dark"] .theme-ocean,
      :where(.middag-root.theme-ocean, .theme-ocean .middag-root)[data-theme="dark"] { --primary: rgb(120, 220, 180); }`;
    const wrong: string[] = [];
    for (const sheets of [
      [host, ...sheetsOf(false), ocean],
      [...sheetsOf(false), ocean, host],
    ])
      for (const dark of [false, true]) {
        await open({ dark, sheets });
        const tokens = () =>
          page.evaluate(() =>
            ["--radius-small", "--elevation-default", "--highlight-1-text"].map((token) =>
              getComputedStyle(document.body).getPropertyValue(token),
            ),
          );
        const before = await tokens();
        if (sheets[0] !== host) expect(before).toEqual(["1px", "1px 1px red", "red"]);
        await page.evaluate(() => {
          document.body.className = "home wp-theme-twentytwentyfive wp-child-theme-x";
          document.body.insertAdjacentHTML("beforeend", '<button id="host">Host</button>');
        });
        const back = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        const where = `${sheets[0] === host ? "host first" : "host last"} ${dark ? "dark" : "light"}`;
        const { fill } = await look("#host");
        if (fill !== "200,0,100") wrong.push(`${where} button of the host: ${fill}`);
        if ((await back()) !== "rgb(250, 240, 230)") wrong.push(`${where} page: ${await back()}`);

        if ((await tokens()).join() !== before.join()) wrong.push(`${where} ${await tokens()}`);

        await page.evaluate(() => document.body.classList.add("theme-ocean"));
        const derived = await page.evaluate(() => {
          const probe = document.createElement("i");
          probe.style.cssText =
            "border-radius: var(--radius-small); color: var(--highlight-1-text)";
          document.querySelector(".middag-root")!.append(probe);
          const { borderTopLeftRadius: radius, color } = getComputedStyle(probe);
          // The same color, mixed by hand.
          probe.style.color = `color-mix(in oklab, rgb(10, 90, 60) 58%, ${document.documentElement.classList.contains("dark") ? "white" : "black"})`;
          const same = getComputedStyle(probe).color === color;
          probe.remove();
          return `${radius} ${same}`;
        });
        if (derived !== "10px true") wrong.push(`${where} tokens of the theme: ${derived}`);
        const own = await look("#button");
        if (own.fill !== (dark ? "120,220,180" : "10,90,60"))
          wrong.push(`${where} registered theme: ${own.fill}`);
        const still = await look("#host");
        if (still.fill !== "200,0,100") wrong.push(`${where} host under the theme: ${still.fill}`);
      }
    expect(wrong).toEqual([]);
  });

  it("takes the brand and the font of Moodle, with the example of the guide", async (ctx) => {
    if (!browser) return ctx.skip();
    const guide = readFileSync(path.join(ROOT, "docs/guides/theme.md"), "utf8");
    const example = /```css\n(\/\* On the page[\s\S]*?)```/.exec(guide)?.[1] ?? "";
    expect(example).toContain("local_yourplugin");
    const css = example.replaceAll("local_yourplugin", "test");
    for (const host of [
      ":root { --primary: #8b1a1a; --font-family-sans-serif: monospace; }",
      ":root { --bs-primary: #8b1a1a; --bs-body-font-family: monospace; }",
    ])
      for (const theme of THEMES) {
        await open({ theme, on: "root", sheets: [host, ...sheetsOf(true), css] });
        const { fill, text } = await lookIn("rest", "#button");
        expect([fill, text]).toEqual(["139,26,26", "255,255,255"]);
        for (const place of ["#button", link, "#table th"])
          expect(await font(place), `${host} ${theme} ${place}`).toBe("monospace");
      }
  });

  const link = "#table td a";
  const font = (selector: string) =>
    page.evaluate((sel) => getComputedStyle(document.querySelector(sel)!).fontFamily, selector);

  it("reads every badge in every style of a theme, and leaves room to touch a small button", async (ctx) => {
    if (!browser) return ctx.skip();
    registerTheme({
      id: "lined",
      badge: { variant: "outline", rounded: false },
      button: { size: "sm" },
    });
    registerTheme({ id: "gentle", badge: { variant: "soft" } });
    const tones = [
      "default",
      "secondary",
      "success",
      "warning",
      "destructive",
      "info",
      "invert",
    ] as const;
    const styles = ["lined", "gentle"].map((theme) =>
      html(
        createElement(
          MIDDAGThemeProvider,
          { theme, children: null },
          ...tones.map((tone) =>
            createElement(Badge, { key: tone, id: `${theme}-${tone}`, defaultVariant: tone }, tone),
          ),
          createElement(Button, { key: "button", id: `${theme}-button` }, "Save"),
        ),
      ),
    );
    await open({ isolated: true });
    await page.evaluate(
      (markup) => {
        document.querySelector(".middag-root > div")!.insertAdjacentHTML("beforeend", markup);
      },
      `<div class="text-foreground">${styles.join("")}</div>`,
    );
    const low: string[] = [];
    for (const theme of THEMES)
      for (const dark of [false, true]) {
        await change({ theme, on: "root", dark });
        for (const style of ["lined", "gentle"])
          for (const tone of tones) {
            const { ratio } = await look(`#${style}-${tone}`);
            if (ratio < 4.5) low.push(`${theme} ${dark} ${style} ${tone}: ${ratio.toFixed(2)}`);
          }
      }
    expect(low).toEqual([]);
    const height = await page.evaluate(
      () => document.getElementById("lined-button")!.getBoundingClientRect().height,
    );
    expect(height).toBe(32);
  });

  describe("a table under the rule of Moodle 5.3", () => {
    // theme/boost/scss/moodle/undo.scss, compiled.
    const HOST = ["thead", "tbody", "tfoot", "tr", "td", "th"]
      .map(
        (part) =>
          `table:not(.table):not(.ygtvtable):not(.table-reboot):not(.yui3-datatable-table) ${part}`,
      )
      .join(",")
      .concat("{border-color:#dee2e6;border-style:solid;border-width:1px}");
    const borders = () =>
      page.evaluate(() =>
        [...document.querySelectorAll("#table :is(thead, tbody, tr, th, td)")].map((el) => {
          const s = getComputedStyle(el);
          return (["Top", "Right", "Bottom", "Left"] as const)
            .map((side) =>
              s[`border${side}Width`] === "0px"
                ? "0"
                : `${s[`border${side}Width`]} ${s[`border${side}Style`]} ${s[`border${side}Color`]}`,
            )
            .join(" | ");
        }),
      );

    it("has the lines that it has outside Moodle, whatever loads last, and leaves the host's tables alone", async (ctx) => {
      if (!browser) return ctx.skip();
      for (const dark of [false, true]) {
        await open({ theme: "classic", on: "root", dark, isolated: true });
        const alone = await borders();
        expect(alone.some((b) => b !== "0 | 0 | 0 | 0")).toBe(true);
        for (const sheets of [
          [HOST, ...sheetsOf(true)],
          [...sheetsOf(true), HOST],
        ]) {
          await open({ theme: "classic", on: "root", dark, sheets });
          expect(await borders()).toEqual(alone);
          const own = await page.evaluate(() => {
            document.body.insertAdjacentHTML(
              "beforeend",
              "<table><tbody><tr><td id='own'>x</td></tr></tbody></table>",
            );
            return getComputedStyle(document.getElementById("own")!).borderLeftWidth;
          });
          expect(own).toBe("1px");
        }
      }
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
