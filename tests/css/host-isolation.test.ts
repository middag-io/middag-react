// @vitest-environment node
/**
 * Host CSS isolation, checked in a real browser engine.
 *
 * jsdom does not implement cascade layers, so this suite compiles the
 * library stylesheet (src/tailwind.css) with the Tailwind CLI and loads it
 * in Chromium next to host-like rules, in a set order. It pins:
 *   - an unlayered host type rule (Moodle's reboot `header`) loses to a
 *     layered utility inside .middag-root and still wins outside it;
 *   - a host class rule (0,1,0) loses inside the root only if its stylesheet
 *     loads before the library's, and a (0,2,0) rule always wins;
 *   - the library's own unlayered host compatibility rules still apply;
 *   - pseudo-elements, SVG presentation attributes, custom properties and
 *     form controls behave as the isolation rule documents.
 *
 * The suite runs in all three engines. Isolation is a cascade behaviour and
 * the cascade is where engines differ; pinning it in Chromium alone was the
 * fourth gap of middag-react#161.
 *
 * Browsers come from playwright-core; Chromium falls back to the local Google
 * Chrome. A missing engine skips locally and fails in CI.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  chromium,
  firefox,
  webkit,
  type Browser,
  type BrowserType,
  type Page,
} from "playwright-core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { DataTable } from "../../src/base/partials/DataTable";
import { BasicShell } from "../../src/base/shell/BasicShell";
import { isolateCss } from "../../src/build/vite-plugin-css-isolate";
import { I18nProvider } from "../../src/i18n/I18nProvider";

/** The props of the page that the rendered component sees. */
const pageProps = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock("../../src/lib/transport-react", async (original) => ({
  ...(await original<typeof import("../../src/lib/transport-react")>()),
  usePage: () => ({ props: pageProps.value }),
}));

// It asks the system for its theme, and there is no window here.
vi.mock("../../src/primitives/reui/sonner", () => ({ Toaster: () => null }));

const ROOT = path.resolve(__dirname, "../..");

/** A theme file as a consumer bundles it: plain CSS, through the isolate pass. */
function themeCss(name: string): string {
  const file = path.join(ROOT, `src/base/theme/themes/${name}.css`);
  return isolateCss(readFileSync(file, "utf8"), { scope: "test" }).css;
}

function compileLibraryCss(): string {
  return isolateCss(rawLibraryCss(), { scope: "test" }).css;
}

let rawCssCache = "";
/** compileRawCss(), compiled once per run. */
function rawLibraryCss(): string {
  return (rawCssCache ||= compileRawCss());
}

/** A theme file as the demo and the sandbox load it: plain, not isolated. */
function rawThemeCss(name: string): string {
  return readFileSync(path.join(ROOT, `src/base/theme/themes/${name}.css`), "utf8");
}

/**
 * Every color token the library declares: the custom properties in the token,
 * theme and entry stylesheets whose name is a color role.
 */
function colorTokens(): string[] {
  const dir = path.join(ROOT, "src/base/theme");
  const files = [
    path.join(ROOT, "src/tailwind.css"),
    ...readdirSync(dir)
      .filter((f) => f.endsWith(".css"))
      .map((f) => path.join(dir, f)),
    ...readdirSync(path.join(dir, "themes")).map((f) => path.join(dir, "themes", f)),
  ];
  const role =
    /(^|-)(background|foreground|card|popover|primary|secondary|muted|accent|destructive|border|input|ring|success|info|warning|invert|highlight-\d+|chart-\d+|sidebar)(-|$)/;
  const names = new Set<string>();
  for (const file of files) {
    for (const m of readFileSync(file, "utf8").matchAll(/(--[a-z0-9-]+)\s*:/g)) {
      if (role.test(m[1].slice(2))) names.add(m[1]);
    }
  }
  return [...names].sort();
}

/** The CLI output before the build's isolate pass (what a consumer bundles). */
function compileRawCss(): string {
  const require = createRequire(import.meta.url);
  const pkg = require.resolve("@tailwindcss/cli/package.json");
  const bin = path.join(
    path.dirname(pkg),
    (require(pkg) as { bin: { tailwindcss: string } }).bin.tailwindcss,
  );
  const dir = mkdtempSync(path.join(tmpdir(), "middag-css-"));
  const out = path.join(dir, "style.css");
  try {
    execFileSync(process.execPath, [bin, "-i", path.join(ROOT, "src/tailwind.css"), "-o", out], {
      cwd: ROOT,
      stdio: "pipe",
    });
    // The shipped stylesheet is the CLI output AFTER the build's isolate
    // transform. Asserting against the raw CLI output would test a stylesheet
    // nobody serves — and would have missed that scoping is half the defence.
    return readFileSync(out, "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
    if (engine === chromium) {
      try {
        return await chromium.launch({ channel: "chrome" });
      } catch (fallbackError) {
        if (process.env.CI) throw fallbackError;
        return null;
      }
    }
    if (process.env.CI) throw error;
    return null;
  }
}

// Per-describe state. These are assigned by the beforeAll inside each engine's
// describe block; a module-level `engine` would be overwritten at collection
// time by the last describe.each entry and every block would run that engine.
let browser: Browser | null = null;
let page: Page;
let libraryCss = "";

/** Renders `body` with the stylesheets in the given order. */
async function render(sheets: string[], body: string): Promise<void> {
  const styles = sheets.map((css) => `<style>${css}</style>`).join("");
  await page.setContent(`<!doctype html><html><head>${styles}</head><body>${body}</body></html>`);
}

function style(selector: string, property: string, pseudo?: string): Promise<string> {
  return page.evaluate(
    ([sel, prop, pse]) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`no element for ${sel}`);
      return getComputedStyle(el, pse ?? null).getPropertyValue(prop);
    },
    [selector, property, pseudo] as const,
  );
}

// Moodle Boost's reboot (theme/boost/scss/bootstrap/_reboot.scss) and a
// Bootstrap-like component class, both unlayered.
const REBOOT = `
  article, aside, figcaption, figure, footer, header, hgroup, main, nav, section { display: block; }
  h1, h2, h3, h4, h5, h6 { margin-top: 0; margin-bottom: .5rem; }
  input, button, select, optgroup, textarea { margin: 0; font-family: inherit; font-size: 20px; line-height: 3; }
  button { border-radius: 0; }
  p::before { content: "host"; }
  input::placeholder { color: rgb(1, 2, 3); }
  li::marker { color: rgb(4, 5, 6); }
  ::selection { background-color: rgb(7, 8, 9); }
  ::file-selector-button { color: rgb(10, 11, 12); }
  svg { fill: red; }
  div { --host-token: 7px; }
`;
const CARD = `.card { display: block; }`;

describe.each(ENGINES)("host CSS isolation in %s", (name, browserType) => {
  beforeAll(async () => {
    browser = await launch(browserType);
    if (!browser) {
      console.warn(`host-isolation: ${name} not found, suite skipped`);
      return;
    }
    libraryCss ||= compileLibraryCss();
    page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    browser = null;
  });

  it("a host type rule loses to a utility inside .middag-root and wins outside", async (ctx) => {
    if (!browser) return ctx.skip();
    await render(
      [REBOOT, libraryCss],
      `<header id="out" class="flex">x</header>
       <div data-middag-scope="test" class="middag-root"><header id="in" class="flex h-14">x</header></div>`,
    );
    expect(await style("#in", "display")).toBe("flex");
    expect(await style("#in", "height")).toBe("56px");
    expect(await style("#out", "display")).toBe("block");
  });

  it("a host class rule loaded before the library loses inside the root", async (ctx) => {
    if (!browser) return ctx.skip();
    await render(
      [CARD, libraryCss],
      `<div class="card flex" id="out">x</div>
       <div data-middag-scope="test" class="middag-root"><div class="card flex" id="in">x</div></div>`,
    );
    expect(await style("#in", "display")).toBe("flex");
    expect(await style("#out", "display")).toBe("block");
  });

  it("a host class rule no longer wins by loading after the library", async (ctx) => {
    if (!browser) return ctx.skip();
    // This used to be a documented limit: a host rule of the same specificity
    // loading later won on source order. The utilities are now important, so
    // order stops deciding and the library keeps its own utility.
    await render(
      [libraryCss, CARD],
      `<div data-middag-scope="test" class="middag-root"><div class="card flex" id="in">x</div></div>`,
    );
    expect(await style("#in", "display")).toBe("flex");
  });

  it("a host rule needs !important to reach a utility at all", async (ctx) => {
    if (!browser) return ctx.skip();
    // (0,2,0) used to win wherever it loaded. Now the utilities are important,
    // so specificity alone no longer settles it — the host has to say
    // !important too, which is a deliberate act rather than an accident of
    // how deeply its selector happens to nest.
    await render(
      [`.middag-root .card { display: block; }`, libraryCss],
      `<div data-middag-scope="test" class="middag-root"><div class="card flex" id="in">x</div></div>`,
    );
    expect(await style("#in", "display")).toBe("flex");
  });

  it("an !important host rule overrides by specificity or by load order", async (ctx) => {
    if (!browser) return ctx.skip();
    // `!important` only gets the host into the same bracket as the utility.
    // Inside the bracket the ordinary cascade decides. A scoped utility is
    // (0,3,0): the scoped root (0,2,0) plus the class (middag-react#252). A
    // host rule at that SAME specificity that loads first still loses — this
    // is the shape of the override a host actually has, and it is worth
    // pinning because Moodle serves the theme before the plugin's stylesheet.
    const root =
      '<div data-middag-scope="test" class="middag-root"><div class="card flex" id="in">x</div></div>';
    await render(
      [`.middag-root[data-middag-scope] .card { display: block !important; }`, libraryCss],
      root,
    );
    expect(await style("#in", "display")).toBe("flex");

    // The unscoped class alone (0,2,0) loses too, wherever it loads first.
    await render([`.middag-root .card { display: block !important; }`, libraryCss], root);
    expect(await style("#in", "display")).toBe("flex");

    // One notch of specificity wins from anywhere.
    await render(
      [`.middag-root[data-middag-scope] .card.card { display: block !important; }`, libraryCss],
      root,
    );
    expect(await style("#in", "display")).toBe("block");

    // So does the same specificity loaded after — Moodle's own
    // `additionalhtmlhead` / theme custom CSS lands there.
    await render(
      [libraryCss, `.middag-root[data-middag-scope] .card { display: block !important; }`],
      root,
    );
    expect(await style("#in", "display")).toBe("block");
  });

  it("keeps the library's unlayered host compatibility rules", async (ctx) => {
    if (!browser) return ctx.skip();
    await render(
      [REBOOT, libraryCss],
      `<div data-middag-scope="test" class="middag-root">
         <a data-slot="skip-link" href="#main" id="skip">Skip</a>
         <h1 data-slot="page-title" id="title">Title</h1>
       </div>`,
    );
    expect(await style("#skip", "position")).toBe("absolute");
    expect(await style("#skip", "width")).toBe("1px");
    expect(await style("#title", "margin-bottom")).toBe("0px");
  });

  it("shows the control of a table row beside the text of its cell, and moves nothing", async (ctx) => {
    if (!browser) return ctx.skip();
    const table = renderToStaticMarkup(
      createElement(
        I18nProvider,
        null,
        createElement(DataTable<{ records: string; name: string }>, {
          // A column of numbers, at the right: the worst place for the control.
          // The long name beside it leaves it only the width of its content.
          columns: [
            { key: "records", label: "#" },
            { key: "name", label: "Name" },
          ],
          rows: [{ records: "1234", name: "A long name ".repeat(8) }],
          rowKey: (row) => row.records,
          onRowClick: () => {},
        }),
      ),
    );
    // The narrowest table: the column has the width of its content.
    await render(
      [REBOOT, libraryCss],
      `<div data-middag-scope="test" class="middag-root" style="width: min-content">${table}</div>`,
    );
    const measure = () =>
      page.evaluate(() => {
        const control = document.querySelector<HTMLElement>("td [data-slot=row-open]")!;
        const cell = control.closest("td")!;
        const text = document.createRange();
        text.selectNodeContents(control.previousElementSibling!);
        return {
          control: control.getBoundingClientRect().toJSON(),
          cell: cell.getBoundingClientRect().toJSON(),
          text: text.getBoundingClientRect().toJSON(),
          cut: cell.scrollWidth > cell.clientWidth,
        };
      });
    const before = await measure();
    await page.focus("td [data-slot=row-open]");
    const after = await measure();

    expect(after.cell.width).toBeLessThan(100);
    expect(after.control.width).toBe(24);
    expect(after.text.right).toBeLessThanOrEqual(after.control.left);
    expect(after.text).toEqual(before.text);
    expect(after.cell).toEqual(before.cell);
    expect(after.cut).toBe(false);
  });

  it("keeps the title of the page and the width of a phone, however many actions there are", async (ctx) => {
    if (!browser) return ctx.skip();
    const shell = (labels: string[]) => {
      pageProps.value = {
        auth: { name: "Dev User" },
        contract: {
          page: {
            key: "tasks",
            title: "Tasks of the whole school",
            breadcrumbs: [],
            actions: labels.map((label) => ({
              id: label,
              label,
              target: { kind: "link", href: "/x" },
            })),
          },
        },
      };
      return renderToStaticMarkup(createElement(I18nProvider, null, createElement(BasicShell)));
    };
    const measure = async (labels: string[]) => {
      await render(
        [REBOOT, "body { margin: 0; }", libraryCss],
        `<div data-middag-scope="test" class="middag-root">${shell(labels)}</div>`,
      );
      return page.evaluate(() => {
        const header = document.querySelector("header")!;
        return {
          page: document.documentElement.scrollWidth,
          title: document.querySelector("[data-slot=page-title]")!.getBoundingClientRect().width,
          header: header.getBoundingClientRect().height,
        };
      });
    };
    const size = page.viewportSize()!;
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      const many = await measure(["New task", "Quick add", "About this list"]);
      expect(many.page).toBe(390);
      expect(many.title).toBeGreaterThanOrEqual(160);
      // One short action still fits beside the title, in one line.
      expect((await measure(["New"])).header).toBe(56);
      // On a wide screen nothing moves, with a long title or with many actions.
      await page.setViewportSize({ width: 1280, height: 844 });
      expect((await measure(["New task", "Quick add", "About this list"])).header).toBe(56);
    } finally {
      await page.setViewportSize(size);
      pageProps.value = {};
    }
  });

  it.each([
    ["::placeholder", "color", '<input id="%s" placeholder="x" />', "rgb(1, 2, 3)"],
    ["::marker", "color", '<li id="%s">x</li>', "rgb(4, 5, 6)"],
    ["::file-selector-button", "color", '<input id="%s" type="file" />', "rgb(10, 11, 12)"],
  ])(
    "a host %s rule loses inside the root and still wins outside",
    async (pseudo, property, markup, hostValue) => {
      // vitest does not pass the test context as a positional argument to an
      // it.each row, so this suite's ctx.skip() pattern is not available here.
      if (!browser) return;
      await render(
        [REBOOT, libraryCss],
        `${markup.replace("%s", "out")}
         <div data-middag-scope="test" class="middag-root">${markup.replace("%s", "in")}</div>`,
      );
      expect(await style("#out", property, pseudo)).toBe(hostValue);
      expect(await style("#in", property, pseudo)).not.toBe(hostValue);
    },
  );

  // ::selection is NOT in the isolation rule and this test says why, so the
  // next person does not "fix" it by adding a selector that does nothing.
  // Highlight pseudo-elements inherit from the ANCESTOR's highlight style, so
  // reverting the direct declaration lets the host's value arrive again by
  // inheritance. Measured: with `.middag-root ::selection` present, the host
  // colour still wins inside the root in Chromium and WebKit; removing the
  // selector changes nothing in any engine.
  it("does not claim to isolate ::selection", async (ctx) => {
    if (!browser) return ctx.skip();
    await render(
      [REBOOT, libraryCss],
      `<p id="out">x</p><div data-middag-scope="test" class="middag-root"><p id="in">x</p></div>`,
    );
    const inside = await style("#in", "background-color", "::selection");
    const outside = await style("#out", "background-color", "::selection");
    // Firefox reverts it, Chromium and WebKit do not. Either way the library
    // makes no promise here; the assertion pins that the host rule is visible
    // somewhere, so a future engine change does not pass unnoticed.
    expect([inside, outside]).toContain("rgb(7, 8, 9)");
  });

  it.each([
    ["bg-primary", "background-color", "rgb(13, 110, 253)"],
    ["text-center", "text-align", "right"],
  ])(
    "a host !important utility named %s loses inside the root and still wins outside",
    async (utility, property, hostValue) => {
      if (!browser) return;
      // Bootstrap ships its OWN utility API under names Tailwind uses, and
      // declares them !important. Cascade layers lose to unlayered CSS whatever
      // the specificity, and `all: revert-layer` does not touch !important — so
      // before the utilities were scoped and marked important, Boost won inside
      // the app: a button rendered Boost blue over the design token.
      await render(
        [`.${utility} { ${property}: ${hostValue} !important; }`, libraryCss],
        `<span id="out" class="${utility}">host chrome</span>
         <div data-middag-scope="test" class="middag-root"><span id="in" class="${utility}">x</span></div>`,
      );

      expect(await style("#in", property)).not.toBe(hostValue);
      // And the defence stays inside: marking the utilities important WITHOUT
      // scoping them made the library override Moodle's own chrome instead.
      expect(await style("#out", property)).toBe(hostValue);
    },
  );

  it("keeps the library's own placeholder styling after the revert", async (ctx) => {
    if (!browser) return ctx.skip();
    await render(
      [REBOOT, libraryCss],
      `<input id="out" class="placeholder:text-muted-foreground" placeholder="x" />
       <div data-middag-scope="test" class="middag-root">
         <input id="in" class="placeholder:text-muted-foreground" placeholder="x" />
       </div>`,
    );
    // The revert must roll host declarations back to the LIBRARY layers, not
    // past them: a form control whose placeholder the library styles has to
    // keep that style, or the fix trades one invisible surface for another.
    // Tailwind's preflight default is color-mix(currentcolor 50%, transparent);
    // seeing that inside the root would mean the utility was reverted away.
    const inside = await style("#in", "color", "::placeholder");
    // Outside the root the host still owns the placeholder, as it should.
    expect(await style("#out", "color", "::placeholder")).toBe("rgb(1, 2, 3)");
    // Inside, the host is gone AND the library's own utility is still there:
    // not the host colour, and not the preflight's half-transparent default.
    expect(inside).not.toBe("rgb(1, 2, 3)");
    expect(inside).not.toContain("oklab(0 0 0 /");
  });

  it("reverts host pseudo-element rules, keeps SVG attributes and custom properties", async (ctx) => {
    if (!browser) return ctx.skip();
    await render(
      [REBOOT, libraryCss],
      `<p id="out">x</p>
       <div data-middag-scope="test" class="middag-root" id="root">
         <p id="in">x</p>
         <svg id="icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M0 0h24"/></svg>
         <div id="tok">x</div>
       </div>`,
    );
    expect(await style("#in", "content", "::before")).toBe("none");
    expect(await style("#out", "content", "::before")).toBe('"host"');
    // The host `svg { fill: red }` is reverted to the presentation attribute.
    expect(await style("#icon", "fill")).toBe("none");
    expect(await style("#icon", "stroke-width")).toBe("2px");
    expect(await style("#icon", "width")).toBe("24px");
    // `all` never resets custom properties.
    expect(await style("#tok", "--host-token")).toBe("7px");
  });

  it("keeps the library look of form controls and does not fall back to browser defaults", async (ctx) => {
    if (!browser) return ctx.skip();
    const markup = `<div data-middag-scope="test" class="middag-root" style="font-size: 16px; line-height: 24px; color: rgb(1, 2, 3)">
         <input id="input" class="h-9 rounded-md border px-3 text-sm">
         <input id="check" type="checkbox">
         <select id="select" class="h-9 appearance-none rounded-md border px-3 text-sm"><option>a</option></select>
         <select id="native" class="h-9 rounded-md border px-3 text-sm"><option>a</option></select>
         <textarea id="textarea" class="rounded-md border px-3 text-sm"></textarea>
         <button id="button" class="h-9 rounded-md px-4 text-sm">Save</button>
         <button id="bare" type="button">Bare</button>
       </div>`;
    const ids = ["#input", "#check", "#select", "#native", "#textarea", "#button", "#bare"];
    const properties = [
      "appearance",
      "font-family",
      "font-size",
      "font-weight",
      "line-height",
      "color",
      "background-color",
      "border-top-width",
      "border-top-style",
      "border-top-left-radius",
      "padding-left",
      "margin-top",
      "height",
    ];
    const snapshot = async () => {
      const out: Record<string, string> = {};
      for (const id of ids)
        for (const prop of properties) out[`${id} ${prop}`] = await style(id, prop);
      return out;
    };

    // With the host reboot loaded first, every control computes exactly as
    // with the library alone.
    await render([libraryCss], markup);
    const alone = await snapshot();
    await render([REBOOT, libraryCss], markup);
    expect(await snapshot()).toEqual(alone);

    // No utility on the bare button: preflight's `font: inherit` applies, not
    // the host's 20px nor the browser's 13.333px.
    expect(alone["#bare font-size"]).toBe("16px");
    expect(alone["#bare color"]).toBe("rgb(1, 2, 3)");
    expect(alone["#button font-size"]).toBe("14px");
    expect(alone["#button border-top-left-radius"]).toBe("6px");
  });
});

describe.each(ENGINES)(
  "design decision rules survive host isolation in %s",
  (name, browserType) => {
    beforeAll(async () => {
      browser = await launch(browserType);
      if (!browser) {
        console.warn(`host-isolation: ${name} not found, suite skipped`);
        return;
      }
      libraryCss ||= compileLibraryCss();
      page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    }, 60_000);

    afterAll(async () => {
      await browser?.close();
      browser = null;
    });

    it("gives warning fills and invalid fields a readable text color", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" style="--warning-foreground: rgb(1, 2, 3); --destructive-text: rgb(4, 5, 6)">
         <span id="warn" class="bg-warning text-white">!</span>
         <div data-slot="field" data-invalid="true" id="field">Name</div>
       </div>`,
      );
      expect(await style("#warn", "color")).toBe("rgb(1, 2, 3)");
      expect(await style("#field", "color")).toBe("rgb(4, 5, 6)");
    });

    it("keeps the toast description in body text color and darkens the light title", async (ctx) => {
      if (!browser) return ctx.skip();
      const toast = (
        wrapper: string,
      ) => `${wrapper}<div data-middag-scope="test" class="middag-root" style="--muted-foreground: rgb(1, 2, 3); --foreground: rgb(4, 5, 6); --destructive-text: rgb(7, 8, 9)">
         <section data-sonner-toaster="true">
           <ol><li data-sonner-toast data-type="error">
             <div data-title id="title">Failed</div>
             <div data-description id="desc">Try again.</div>
           </li></ol>
         </section>
       </div>${wrapper ? "</div>" : ""}
       <span id="mix" style="color: color-mix(in oklab, rgb(7, 8, 9) 80%, black)">ref</span>`;

      // Light mode: description muted, title is the type color 20% toward black.
      await render([libraryCss], toast(""));
      expect(await style("#desc", "color")).toBe("rgb(1, 2, 3)");
      expect(await style("#title", "color")).toBe(await style("#mix", "color"));

      // Dark mode by class on <html>: description foreground, title the type color.
      await render([libraryCss], toast(""));
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      expect(await style("#desc", "color")).toBe("rgb(4, 5, 6)");
      expect(await style("#title", "color")).toBe("rgb(7, 8, 9)");

      // Dark mode by data-theme on an ancestor: same result.
      await render([libraryCss], toast('<div data-theme="dark">'));
      expect(await style("#desc", "color")).toBe("rgb(4, 5, 6)");
      expect(await style("#title", "color")).toBe("rgb(7, 8, 9)");
    });

    it("paints success, warning and info buttons with the role colors of the theme", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" style="--success: rgb(1, 2, 3); --success-foreground: rgb(4, 5, 6); --warning: rgb(7, 8, 9); --warning-foreground: rgb(10, 11, 12); --info: rgb(13, 14, 15); --info-foreground: rgb(16, 17, 18)">
         <button data-slot="button" data-intent="success" id="ok" class="bg-primary text-primary-foreground">x</button>
         <button data-slot="button" data-intent="warning" id="warn" class="bg-primary text-primary-foreground">x</button>
         <button data-slot="button" data-intent="info" id="info" class="bg-primary text-primary-foreground">x</button>
       </div>`,
      );
      expect(await style("#ok", "background-color")).toBe("rgb(1, 2, 3)");
      expect(await style("#ok", "color")).toBe("rgb(4, 5, 6)");
      expect(await style("#warn", "background-color")).toBe("rgb(7, 8, 9)");
      expect(await style("#warn", "color")).toBe("rgb(10, 11, 12)");
      expect(await style("#info", "background-color")).toBe("rgb(13, 14, 15)");
      expect(await style("#info", "color")).toBe("rgb(16, 17, 18)");
    });

    it("lets a host override a token on the root or an ancestor, whatever holds the theme class", async (ctx) => {
      if (!browser) return ctx.skip();
      const bg = () => style("#x", "background-color");
      // The host sets the primary color on its plugin's root, loaded before the
      // library. The tokens now live on the scoped root (0,2,0), so the
      // documented selector adds `html` (0,2,1) to win in any order.
      const host = `html .middag-root[data-middag-scope="test"] { --primary: rgb(1, 2, 3); }`;
      for (const markup of [
        `<div class="theme-classic"><div data-middag-scope="test" class="middag-root"><button id="x" class="bg-primary">x</button></div></div>`,
        `<div data-middag-scope="test" class="middag-root theme-classic"><button id="x" class="bg-primary">x</button></div>`,
        `<div data-middag-scope="test" class="middag-root"><button id="x" class="bg-primary">x</button></div>`,
      ]) {
        await render([host, libraryCss], markup);
        expect(await bg()).toBe("rgb(1, 2, 3)");
      }
    });

    it("follows the host dark mode through .dark or data-theme on any ancestor", async (ctx) => {
      if (!browser) return ctx.skip();
      const markup = (open: string) =>
        `${open}<div class="theme-classic"><div data-middag-scope="test" class="middag-root"><button id="x" class="bg-background">x</button></div></div></div>`;
      await render([libraryCss], markup("<div>"));
      const light = await style("#x", "background-color");
      // Not on <html>: a wrapper the host controls.
      await render([libraryCss], markup('<div class="dark">'));
      const dark = await style("#x", "background-color");
      expect(dark).not.toBe(light);
      await render([libraryCss], markup('<div data-theme="dark">'));
      expect(await style("#x", "background-color")).toBe(dark);
      // And a host override of a dark token reaches the utilities.
      await render(
        [
          `html .dark .middag-root[data-middag-scope="test"] { --background: rgb(9, 9, 9); }`,
          libraryCss,
        ],
        markup('<div class="dark">'),
      );
      expect(await style("#x", "background-color")).toBe("rgb(9, 9, 9)");
    });

    it("turns the theme tokens and the dark: variant on under the same condition, and keeps the destructive fill readable", async (ctx) => {
      if (!browser) return ctx.skip();
      // Dark mode is a .dark or a [data-theme="dark"] on the root or on an
      // ancestor (a .dark on the root alone is not supported). The tokens and
      // the ReUI dark: styles must agree in every supported placement; before,
      // a host that marked dark mode only with data-theme got dark tokens
      // under the light ReUI styles (Classic destructive at 3.93:1).
      const classicCss = themeCss("classic");
      const middagCss = themeCss("middag");
      const markers: Array<[string, boolean, (root: string) => string, string?]> = [
        ["light", false, (root) => root],
        ["ancestor .dark", true, (root) => `<div class="dark">${root}</div>`],
        ["ancestor data-theme", true, (root) => `<div data-theme="dark">${root}</div>`],
        ["root data-theme", true, (root) => root.replace("<div ", '<div data-theme="dark" ')],
        [
          "html.dark and root data-theme",
          true,
          (root) => root.replace("<div ", '<div data-theme="dark" '),
          "dark",
        ],
      ];
      for (const theme of ["", "theme-classic", "theme-middag"]) {
        for (const [name, dark, place, htmlClass] of markers) {
          await render(
            [libraryCss, classicCss, middagCss],
            place(
              `<div data-middag-scope="test" class="middag-root ${theme} bg-background" id="root"><button data-slot="button" data-variant="destructive" id="b" class="bg-destructive text-white dark:bg-destructive/60">x</button></div>`,
            ),
          );
          if (htmlClass) {
            await page.evaluate((c) => document.documentElement.classList.add(c), htmlClass);
          }
          const out = await page.evaluate(() => {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 1;
            const ctx2d = canvas.getContext("2d", { willReadFrequently: true })!;
            const rgb = (color: string, base: number[]) => {
              ctx2d.fillStyle = `rgb(${base.join(",")})`;
              ctx2d.fillRect(0, 0, 1, 1);
              ctx2d.fillStyle = color;
              ctx2d.fillRect(0, 0, 1, 1);
              return Array.from(ctx2d.getImageData(0, 0, 1, 1).data).slice(0, 3);
            };
            const lum = ([r, g, b]: number[]) => {
              const f = (v: number) =>
                (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
              return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            const page = rgb(
              getComputedStyle(document.getElementById("root")!).backgroundColor,
              [255, 255, 255],
            );
            const button = getComputedStyle(document.getElementById("b")!);
            const fill = rgb(button.backgroundColor, page);
            const [a, b] = [lum(fill), lum(rgb(button.color, fill))];
            return {
              darkTokens: lum(page) < 0.2,
              darkVariant: /\/ 0\.6\)|, 0\.6\)/.test(button.backgroundColor),
              ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
            };
          });
          const where = `${theme || "no theme"} ${name}`;
          expect(out.darkTokens, where).toBe(dark);
          expect(out.darkVariant, where).toBe(dark);
          expect(out.ratio, where).toBeGreaterThanOrEqual(4.5);
          await page.evaluate(() => document.documentElement.removeAttribute("class"));
        }
      }
    });

    it("component-decisions.css applies inside .middag-root", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root">
         <div data-slot="card" id="card" class="shadow-sm">x</div>
         <div data-slot="timeline" data-orientation="vertical">
           <div data-slot="timeline-item" id="item">
             <div data-slot="timeline-separator" id="sep" style="position:absolute"></div>
           </div>
         </div>
         <span data-slot="tabs-indicator" id="ind" style="--tab-x: 12px"></span>
       </div>`,
      );
      expect(await style("#card", "box-shadow")).toBe("none");
      expect(await style("#sep", "content", "::after")).toBe('""');
      expect(await style("#sep", "transform", "::after")).toBe("matrix(1, 0, 0, 0, 0, 0)");
      expect(await style("#ind", "position")).toBe("absolute");
      expect(await style("#ind", "transform")).toBe("matrix(1, 0, 0, 1, 12, 0)");
    });

    it("gives every overlay the overlay elevation and the selected border 2px", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" style="--elevation-overlay: rgb(1, 2, 3) 0px 9px 9px 0px; --border-selected: rgb(4, 5, 6)">
         <div data-slot="dialog-content" data-state="open" id="dialog" class="shadow-lg">x</div>
         <div data-slot="dropdown-menu-content" data-state="open" id="menu" class="shadow-md">x</div>
         <div id="card" class="border-selected border">x</div>
       </div>`,
      );
      expect(await style("#dialog", "box-shadow")).toBe("rgb(1, 2, 3) 0px 9px 9px 0px");
      expect(await style("#menu", "box-shadow")).toBe("rgb(1, 2, 3) 0px 9px 9px 0px");
      expect(await style("#card", "border-top-color")).toBe("rgb(4, 5, 6)");
      expect(await style("#card", "outline-width")).toBe("1px");
    });

    it("keeps a loading button's width while it shows the spinner and text (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      const button = (id: string, loading: boolean, label: string, progress: string) =>
        `<button data-slot="button" id="${id}" ${loading ? "data-loading" : ""} class="inline-flex h-9 gap-2 px-4 opacity-100">
           <span data-slot="loading-button-content"><span data-slot="loading-button-label" id="${id}-label">${label}</span><span data-slot="loading-button-progress" id="${id}-progress"><svg width="16" height="16"></svg>${progress}</span></span>
         </button>`;
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" style="--opacity-disabled: 0.25">
         ${button("idle", false, "Save changes", "Saving…")}
         ${button("busy", true, "Save changes", "Saving…")}
         ${button("short", false, "Save", "Saving \u2007\u20075%")}
         ${button("short-busy", true, "Save", "Saving 100%")}
       </div>`,
      );
      const width = (sel: string) =>
        page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().width, sel);
      // Same width idle and loading, whichever layer is the wider.
      expect(await width("#busy")).toBe(await width("#idle"));
      expect(await width("#short-busy")).toBe(await width("#short"));
      expect(await style("#idle-progress", "visibility")).toBe("hidden");
      expect(await style("#idle-label", "visibility")).toBe("visible");
      expect(await style("#busy-label", "visibility")).toBe("hidden");
      expect(await style("#busy-progress", "visibility")).toBe("visible");
      // Both layers in one cell: the loading content sits where the label is.
      const left = (sel: string) =>
        page.evaluate((s) => document.querySelector(s)!.getBoundingClientRect().left, sel);
      // Full color while loading: the text reads as it does at rest.
      expect(await style("#busy", "opacity")).toBe("1");
      expect(await style("#busy", "cursor")).toBe("progress");
      expect(Math.abs((await left("#busy-label")) - (await left("#busy-progress")))).toBeLessThan(
        40,
      );
      expect(await style("#busy-progress", "font-variant-numeric")).toBe("tabular-nums");
    });

    it("hovers the ghost icon button with the theme's fill, a step up in a lit row (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      // Headless engines do not hold :hover from a synthetic pointer, so the
      // rules are read from the stylesheet as the browser parsed it: they
      // target the ghost icon sizes only, paint the theme token, and outrank
      // the hover utility they replace (both important, specificity decides).
      await render([libraryCss], `<div data-middag-scope="test" class="middag-root"></div>`);
      const rules = await page.evaluate(() => {
        const found: {
          selector: string;
          bg: string;
          color: string;
          important: string;
          text: string;
        }[] = [];
        for (const sheet of Array.from(document.styleSheets)) {
          const walk = (list: CSSRuleList): void => {
            for (const rule of Array.from(list)) {
              if (
                rule instanceof CSSStyleRule &&
                rule.selectorText.includes('[data-size^="icon"]:hover')
              ) {
                found.push({
                  selector: rule.selectorText,
                  bg: rule.style.getPropertyValue("background-color"),
                  color: rule.style.getPropertyValue("color"),
                  important: rule.style.getPropertyPriority("background-color"),
                  text: rule.cssText,
                });
              }
              if ("cssRules" in rule) walk((rule as CSSGroupingRule).cssRules);
            }
          };
          walk(sheet.cssRules);
        }
        return found;
      });
      expect(rules).toHaveLength(2);
      const [plain, inRow] = rules;
      expect(plain.selector).toBe(
        '.middag-root[data-middag-scope="test"] [data-slot="button"][data-variant="ghost"][data-size^="icon"]:hover',
      );
      expect(plain.bg).toBe("var(--icon-button-hover, var(--muted))");
      expect(plain.color).toBe("var(--icon-button-hover-foreground, var(--foreground))");
      expect(plain.important).toBe("important");
      expect(inRow.selector).toContain('[data-slot="table-row"]:is(:hover');
      // The build adds a plain fallback and nests the color-mix in @supports.
      expect(inRow.text.replace(/\s+/g, " ")).toContain("var(--foreground) 10%");
      expect(inRow.important).toBe("important");
    });

    it("sets the icon button hover per theme, also with the theme class on an ancestor (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      const markup = (theme: string, onRoot: boolean) =>
        onRoot
          ? `<div data-middag-scope="test" class="middag-root ${theme}"><i id="x"></i></div>`
          : `<div class="${theme}"><div data-middag-scope="test" class="middag-root"><i id="x"></i></div></div>`;
      /** The color a background of `value` computes to inside the root. */
      const fill = (value: string) =>
        page.evaluate((v) => {
          const probe = document.createElement("b");
          probe.style.backgroundColor = v;
          document.getElementById("x")!.appendChild(probe);
          const color = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return color;
        }, value);
      const classicCss = themeCss("classic");
      const middagCss = themeCss("middag");
      for (const onRoot of [true, false]) {
        await render([libraryCss, classicCss, middagCss], markup("theme-middag", onRoot));
        const accent = await fill("var(--accent)");
        expect(accent).not.toBe(await fill("var(--muted)"));
        expect(await fill("var(--icon-button-hover)")).toBe(accent);
        await render([libraryCss, classicCss, middagCss], markup("theme-classic", onRoot));
        expect(await fill("var(--icon-button-hover)")).toBe(await fill("var(--muted)"));
      }
    });

    it("carries the tooltip and touch target tokens into the plugin scope (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" id="root"></div><div id="outside"></div>`,
      );
      expect((await style("#root", "--tooltip-width")).trim()).toBe("240px");
      expect((await style("#root", "--tooltip-width-wide")).trim()).toBe("420px");
      expect((await style("#root", "--target-size-min")).trim()).toBe("24px");
      // The pass moved them off :root: the host page does not get them.
      expect((await style("#outside", "--tooltip-width")).trim()).toBe("");
    });

    it("sizes the tooltip to its text up to the cap and lets the pointer through (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      const long = "A long tooltip text that needs more than one line to fit. ".repeat(4);
      // Positioned like Radix places it: absolute content with only a cap
      // would shrink to its narrowest line.
      const tip = (id: string, text: string, attrs = "") =>
        `<div data-slot="tooltip-content" id="${id}" ${attrs} class="w-fit px-3 text-balance" style="position:absolute;top:0;left:0">${text}</div>`;
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" style="--tooltip-width-wide: 300px">
         ${tip("short", "Copy")}
         ${tip("medium", "Duplicates the course")}
         ${tip("long", long)}
         ${tip("wide", long, 'data-width="wide"')}
         ${tip("room", long, 'data-width="wide" style="--radix-tooltip-content-available-width: 200px"')}
       </div>`,
      );
      const box = (sel: string) =>
        page.evaluate((s) => {
          const r = document.querySelector(s)!.getBoundingClientRect();
          return { w: r.width, h: r.height };
        }, sel);
      const line = (await box("#short")).h;
      expect((await box("#short")).w).toBeLessThan(240);
      // A medium text that fits in 240px stays on one line.
      expect((await box("#medium")).w).toBeLessThan(240);
      expect((await box("#medium")).h).toBe(line);
      expect((await box("#long")).w).toBe(240);
      expect((await box("#wide")).w).toBe(300);
      // Never wider than the room Radix measures to the screen edge.
      expect((await box("#room")).w).toBe(200);
      expect(await style("#long", "pointer-events")).toBe("none");
    });

    it("gives checkbox and radio a 24px hit area without moving them (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root">
         <button data-slot="checkbox" id="cb" class="size-4 border" style="position:absolute;left:40px;top:40px"></button>
         <button data-slot="radio-group-item" id="rd" class="size-4 border" style="position:absolute;left:40px;top:100px"></button>
       </div>`,
      );
      for (const id of ["#cb", "#rd"]) {
        expect(await style(id, "width")).toBe("16px");
        expect(await style(id, "width", "::before")).toBe("24px");
        expect(await style(id, "height", "::before")).toBe("24px");
      }
      // A point 3px outside the 16px box (inside the 24px area) hits the control.
      const hit = (x: number, y: number) =>
        page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.id ?? null, [x, y] as const);
      expect(await hit(37, 37)).toBe("cb");
      expect(await hit(59, 103)).toBe("rd");
      expect(await hit(30, 30)).not.toBe("cb");
    });

    it("dims the ReUI disabled controls by the opacity token, once (middag-react#206)", async (ctx) => {
      if (!browser) return ctx.skip();
      await render(
        [libraryCss],
        `<div data-middag-scope="test" class="middag-root" style="--opacity-disabled: 0.3">
         <button data-slot="button" id="button" class="disabled:opacity-50" disabled>x</button>
         <button data-slot="button" id="loading" class="disabled:opacity-50" data-loading aria-busy="true">x</button>
         <button data-slot="checkbox" id="checkbox" class="disabled:opacity-50" disabled></button>
         <input data-slot="input" id="input" class="disabled:opacity-50" disabled />
         <div data-slot="dropdown-menu-item" id="item" class="data-[disabled]:opacity-50" data-disabled>x</div>
         <div data-slot="field" class="group/field" data-disabled="true" id="field">
           <label data-slot="field-label" id="field-label" class="group-data-[disabled=true]/field:opacity-50">Name</label>
         </div>
         <button data-slot="button" id="enabled">x</button>
       </div>`,
      );
      for (const id of ["button", "checkbox", "input", "item", "field-label"]) {
        expect(await style(`#${id}`, "opacity"), id).toBe("0.3");
      }
      // Loading is not disabled; the field around a dimmed label is not dimmed
      // too (that would compound to 0.09); an enabled control is untouched.
      expect(await style("#loading", "opacity")).toBe("1");
      expect(await style("#field", "opacity")).toBe("1");
      expect(await style("#enabled", "opacity")).toBe("1");
    });

    it("applies the solid button hover over the ReUI utilities, paired with the rest fill, at 4.5:1 (middag-react#206)", async (ctx) => {
      // Real cascade, not a rule rebuilt by hand: the hover is forced on every
      // button through the DevTools protocol, which only Chromium speaks.
      if (!browser || name !== "chromium") return ctx.skip();
      const classicCss = themeCss("classic");
      const middagCss = themeCss("middag");
      const solid = "bg-primary text-primary-foreground hover:bg-primary/90";
      const destructive =
        "bg-destructive text-white hover:bg-destructive/90 dark:bg-destructive/60";
      const buttons = [
        ["primary", 'data-variant="default"', solid],
        ["destructive", 'data-variant="destructive"', destructive],
        ["success", 'data-variant="default" data-intent="success"', solid],
        ["warning", 'data-variant="default" data-intent="warning"', solid],
        ["info", 'data-variant="default" data-intent="info"', solid],
      ]
        .map(
          ([id, attrs, cls]) =>
            `<button data-slot="button" ${attrs} id="${id}" class="${cls}">x</button>`,
        )
        .join("");
      // Light; dark by class above the root (what the appearance switch sets,
      // with data-theme on the root); dark by data-theme only, where the ReUI
      // dark: variant does not apply and the destructive fill stays full.
      const modes: Array<[string, (root: string) => string]> = [
        ["light", (root) => root],
        [
          "dark class",
          (root) =>
            `<div class="dark">${root.replace('class="', 'data-theme="dark" class="')}</div>`,
        ],
        ["dark data-theme", (root) => `<div data-theme="dark">${root}</div>`],
      ];
      const ratios = async () =>
        page.evaluate(() => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const ctx2d = canvas.getContext("2d", { willReadFrequently: true })!;
          const rgb = (color: string, base: number[]) => {
            ctx2d.fillStyle = `rgb(${base.join(",")})`;
            ctx2d.fillRect(0, 0, 1, 1);
            ctx2d.fillStyle = color;
            ctx2d.fillRect(0, 0, 1, 1);
            return Array.from(ctx2d.getImageData(0, 0, 1, 1).data).slice(0, 3);
          };
          const lum = ([r, g, b]: number[]) => {
            const f = (v: number) =>
              (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
          };
          const pageBg = rgb(
            getComputedStyle(document.getElementById("root")!).backgroundColor,
            [255, 255, 255],
          );
          const out: Record<string, { fill: string; ratio: number }> = {};
          for (const button of Array.from(document.querySelectorAll("button"))) {
            const style = getComputedStyle(button);
            const bg = rgb(style.backgroundColor, pageBg);
            const [a, b] = [lum(bg), lum(rgb(style.color, bg))];
            out[button.id] = {
              fill: style.backgroundColor,
              ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
            };
          }
          return out;
        });
      for (const theme of ["theme-classic", "theme-middag"]) {
        for (const [mode, wrap] of modes) {
          await render(
            [libraryCss, classicCss, middagCss],
            `<div style="padding: 200px">${wrap(`<div data-middag-scope="test" class="middag-root ${theme} bg-background" id="root">${buttons}</div>`)}</div>`,
          );
          await page.mouse.move(5, 5);
          const rest = await ratios();
          const cdp = await page.context().newCDPSession(page);
          await cdp.send("DOM.enable");
          await cdp.send("CSS.enable");
          const { root } = await cdp.send("DOM.getDocument");
          const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
            nodeId: root.nodeId,
            selector: "button",
          });
          for (const nodeId of nodeIds) {
            await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover"] });
          }
          const hover = await ratios();
          await cdp.detach();
          for (const id of Object.keys(rest)) {
            const where = `${theme} ${mode} ${id}`;
            // The hover applies (it did not in the isolated build while the
            // ReUI hover utilities out-ranked it) and moves away from the text.
            expect(hover[id].fill, where).not.toBe(rest[id].fill);
            expect(hover[id].ratio, where).toBeGreaterThan(rest[id].ratio);
            expect(hover[id].ratio, where).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });

    it("draws the switch icon on the thumb only with data-icons, light and dark (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      const markup = (wrap: string) =>
        `${wrap}<div data-middag-scope="test" class="middag-root" style="--primary: rgb(1, 2, 3); --muted-foreground: rgb(4, 5, 6); --background: rgb(7, 8, 9); --foreground: rgb(10, 11, 12); --primary-foreground: rgb(13, 14, 15)">
         <button data-slot="switch" data-icons data-state="checked"><span data-slot="switch-thumb" data-state="checked" id="on" class="block size-4"></span></button>
         <button data-slot="switch" data-icons data-state="unchecked"><span data-slot="switch-thumb" data-state="unchecked" id="off" class="block size-4"></span></button>
         <button data-slot="switch" data-state="checked"><span data-slot="switch-thumb" data-state="checked" id="plain" class="block size-4"></span></button>
       </div>${wrap ? "</div>" : ""}`;
      await render([libraryCss], markup(""));
      expect(await style("#on", "background-color", "::before")).toBe("rgb(1, 2, 3)");
      expect(await style("#off", "background-color", "::before")).toBe("rgb(4, 5, 6)");
      // Inset 20%: the icon is 60% of the 16px thumb.
      expect(parseFloat(await style("#on", "width", "::before"))).toBeCloseTo(9.6, 0);
      expect(await style("#plain", "content", "::before")).toBe("none");
      // Dark mode, by class or by data-theme alone: the light thumb carries a
      // dark X, the checked thumb keeps the primary check.
      for (const wrap of ['<div class="dark">', '<div data-theme="dark">']) {
        await render([libraryCss], markup(wrap));
        expect(await style("#off", "background-color")).toBe("rgb(10, 11, 12)");
        expect(await style("#off", "background-color", "::before")).toBe("rgb(7, 8, 9)");
        expect(await style("#on", "background-color")).toBe("rgb(13, 14, 15)");
        expect(await style("#on", "background-color", "::before")).toBe("rgb(1, 2, 3)");
      }
    });

    it("resolves every color token the same with and without the isolate pass", async (ctx) => {
      if (!browser) return ctx.skip();
      // The demo and the sandbox load the stylesheets as they are; a consumer
      // bundle loads them through the isolate pass, which ranks the engine's
      // dark token blocks (0,3,0) above the light theme blocks (0,2,0). A token
      // a theme leaves out of its dark block then showed the engine's dark value
      // in the bundle only (the MIDDAG status fills, 1.2-1.5:1).
      const tokens = colorTokens();
      const plain = [rawLibraryCss(), rawThemeCss("classic"), rawThemeCss("middag")];
      const isolated = [libraryCss, themeCss("classic"), themeCss("middag")];
      const markup = (theme: string, onRoot: boolean, dataTheme: boolean, scoped: boolean) => {
        const attr = scoped ? ' data-middag-scope="test"' : "";
        const cls = onRoot && theme ? `middag-root ${theme}` : "middag-root";
        let html = `<div class="${cls}"${attr}><i id="x"></i></div>`;
        if (!onRoot && theme) html = `<div class="${theme}">${html}</div>`;
        return dataTheme ? `<div data-theme="dark">${html}</div>` : html;
      };
      /** Each token as the rgba a canvas paints it, read inside the root. */
      const read = () =>
        page.evaluate((names) => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const ctx2d = canvas.getContext("2d", { willReadFrequently: true })!;
          const cs = getComputedStyle(document.getElementById("x")!);
          return Object.fromEntries(
            names.map((n) => {
              const v = cs.getPropertyValue(n).trim();
              if (!v || !CSS.supports("color", v)) return [n, v];
              ctx2d.clearRect(0, 0, 1, 1);
              ctx2d.fillStyle = "#000";
              ctx2d.fillStyle = v;
              ctx2d.fillRect(0, 0, 1, 1);
              return [n, Array.from(ctx2d.getImageData(0, 0, 1, 1).data).join(",")];
            }),
          );
        }, tokens);
      const differences: string[] = [];
      for (const theme of ["theme-classic", "theme-middag", ""]) {
        for (const mode of ["light", "dark class", "dark data-theme"]) {
          for (const onRoot of theme ? [true, false] : [true]) {
            const values = [];
            for (const scoped of [false, true]) {
              await render(
                scoped ? isolated : plain,
                markup(theme, onRoot, mode === "dark data-theme", scoped),
              );
              if (mode === "dark class") {
                await page.evaluate(() => document.documentElement.classList.add("dark"));
              }
              values.push(await read());
            }
            for (const t of tokens) {
              if (values[0][t] !== values[1][t]) {
                differences.push(
                  `${theme || "no theme"} ${mode} ${onRoot ? "on root" : "on ancestor"} ${t}: ${values[0][t]} / ${values[1][t]}`,
                );
              }
            }
          }
        }
      }
      expect(tokens.length).toBeGreaterThan(100);
      expect(differences).toEqual([]);
    });

    it("keeps status, invert and primary fills readable in the isolated CSS, light and dark", async (ctx) => {
      if (!browser) return ctx.skip();
      const pairs = [
        ["success", "success-foreground"],
        ["info", "info-foreground"],
        ["warning", "warning-foreground"],
        ["destructive", "destructive-foreground"],
        ["invert", "invert-foreground"],
        ["primary", "primary-foreground"],
      ];
      const sheets = [libraryCss, themeCss("classic"), themeCss("middag")];
      const failing: string[] = [];
      for (const theme of ["theme-classic", "theme-middag"]) {
        for (const wrap of ["", '<div class="dark">', '<div data-theme="dark">']) {
          await render(
            sheets,
            `${wrap}<div data-middag-scope="test" class="middag-root ${theme}">${pairs
              .map(
                ([fill, text], i) =>
                  `<b id="p${i}" style="background-color: var(--${fill}); color: var(--${text})">x</b>`,
              )
              .join("")}</div>${wrap ? "</div>" : ""}`,
          );
          const ratios = await page.evaluate((count) => {
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 1;
            const ctx2d = canvas.getContext("2d", { willReadFrequently: true })!;
            const rgb = (c: string) => {
              ctx2d.fillStyle = "#fff";
              ctx2d.fillRect(0, 0, 1, 1);
              ctx2d.fillStyle = c;
              ctx2d.fillRect(0, 0, 1, 1);
              return Array.from(ctx2d.getImageData(0, 0, 1, 1).data).slice(0, 3);
            };
            const lum = ([r, g, b]: number[]) => {
              const f = (v: number) => {
                const s = v / 255;
                return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
              };
              return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            return Array.from({ length: count }, (_, i) => {
              const cs = getComputedStyle(document.getElementById(`p${i}`)!);
              const a = lum(rgb(cs.backgroundColor));
              const b = lum(rgb(cs.color));
              return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
            });
          }, pairs.length);
          ratios.forEach((ratio, i) => {
            if (ratio < 4.5) {
              failing.push(
                `${theme} ${wrap || "light"} ${pairs[i].join("/")}: ${ratio.toFixed(2)}`,
              );
            }
          });
        }
      }
      expect(failing).toEqual([]);
    });

    it("animates the check and the radio dot, and stops under reduced motion (middag-react#207)", async (ctx) => {
      if (!browser) return ctx.skip();
      const markup = `<div data-middag-scope="test" class="middag-root">
         <button data-slot="checkbox" id="cb"><span data-slot="checkbox-indicator" data-state="checked" id="check"></span></button>
         <button data-slot="radio-group-item" id="rd"><span data-slot="radio-group-indicator" data-state="checked" id="dot"></span></button>
       </div>`;
      await render([libraryCss], markup);
      expect(await style("#check", "animation-name")).toBe("middag-check-in");
      expect(await style("#dot", "animation-name")).toBe("middag-dot-in");
      expect(await style("#cb", "transition-property")).toContain("background-color");
      await page.emulateMedia({ reducedMotion: "reduce" });
      try {
        await render([libraryCss], markup);
        expect(await style("#check", "animation-name")).toBe("none");
        expect(await style("#dot", "animation-name")).toBe("none");
        expect(await style("#cb", "transition-property")).toBe("none");
      } finally {
        await page.emulateMedia({ reducedMotion: null });
      }
    });
  },
);

/**
 * Two plugins on one page (middag-react#252): each ships its own copy of the
 * library CSS, maybe from another version, scoped to its own component name.
 */
describe.each(ENGINES)("two plugin scopes on one page in %s", (name, browserType) => {
  let pluginA = "";
  let pluginB = "";

  beforeAll(async () => {
    browser = await launch(browserType);
    if (!browser) {
      console.warn(`host-isolation: ${name} not found, suite skipped`);
      return;
    }
    const raw = compileRawCss();
    const theme = (file: string) =>
      readFileSync(path.join(ROOT, "src/base/theme/themes", file), "utf8");
    pluginA = isolateCss(`${raw}\n${theme("classic.css")}`, { scope: "local_a" }).css;
    // Plugin B stands for a NEWER copy of the library: its own `p-4` is 2rem.
    pluginB = isolateCss(`${raw}\n${theme("middag.css")}\n@layer utilities{.p-4{padding:2rem}}`, {
      scope: "local_b",
    }).css;
    page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    browser = null;
  });

  const MARKUP = `
    <div class="middag-root theme-classic" data-middag-scope="local_a">
      <button id="a" class="bg-primary p-4">A</button>
    </div>
    <div class="middag-root theme-middag" data-middag-scope="local_b">
      <button id="b" class="bg-primary p-4">B</button>
    </div>
    <div id="middag-portals-local_a" class="middag-root theme-classic" data-middag-portals data-middag-scope="local_a">
      <div id="pa" class="bg-primary p-4">dialog A</div>
    </div>
    <div id="middag-portals-local_b" class="middag-root theme-middag" data-middag-portals data-middag-scope="local_b">
      <div id="pb" class="bg-primary p-4">dialog B</div>
    </div>`;

  it("keeps each plugin's CSS, theme tokens and portal container apart, whatever loads last", async (ctx) => {
    if (!browser) return ctx.skip();
    for (const order of [
      [pluginA, pluginB],
      [pluginB, pluginA],
    ]) {
      await render(order, MARKUP);
      // Each root and its dialog read their own theme…
      const a = await style("#a", "background-color");
      const b = await style("#b", "background-color");
      expect(a).not.toBe(b);
      expect(await style("#pa", "background-color")).toBe(a);
      expect(await style("#pb", "background-color")).toBe(b);
      // …and their own copy of the utilities: B's newer p-4 stays in B.
      expect(await style("#a", "padding-top")).toBe("16px");
      expect(await style("#pa", "padding-top")).toBe("16px");
      expect(await style("#b", "padding-top")).toBe("32px");
      expect(await style("#pb", "padding-top")).toBe("32px");
    }
  });

  it("keeps a host token override inside one scope", async (ctx) => {
    if (!browser) return ctx.skip();
    await render([pluginA, pluginB], MARKUP);
    const before = await style("#b", "background-color");
    await render(
      [
        `html .middag-root[data-middag-scope="local_a"] { --primary: rgb(1, 2, 3); }`,
        pluginA,
        pluginB,
      ],
      MARKUP,
    );
    expect(await style("#a", "background-color")).toBe("rgb(1, 2, 3)");
    expect(await style("#pa", "background-color")).toBe("rgb(1, 2, 3)");
    expect(await style("#b", "background-color")).toBe(before);
    expect(await style("#pb", "background-color")).toBe(before);
  });

  it("follows the global dark mode inside each scope", async (ctx) => {
    if (!browser) return ctx.skip();
    await render([pluginA, pluginB], MARKUP);
    const lightA = await style("#a", "background-color");
    const lightB = await style("#b", "background-color");
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    expect(await style("#a", "background-color")).not.toBe(lightA);
    expect(await style("#b", "background-color")).not.toBe(lightB);
  });
});

/**
 * Where the unwrapped block lands, checked without a browser.
 *
 * A consumer bundle concatenates several Tailwind emissions: the one this
 * pass unwraps, plus this library's and react-pro's prebuilt stylesheets,
 * which arrive ALREADY unwrapped, scoped and important. Those are invisible
 * to the pass — they carry no `@layer` — so it cannot reorder them, and
 * anything it emits before them loses every tie.
 */
describe("isolateCss puts the unwrapped rules at the end", () => {
  // `.hidden` and `md:flex` are the real pair: a sidebar container is
  // `hidden … md:flex`, and a `.hidden` that lands after the `md:flex`
  // variant makes the sidebar vanish at desktop width.
  const PREBUILT = ".middag-root .hidden,.middag-root.hidden{display:none !important}";
  // The pass scopes the prebuilt rules too (middag-react#252), so look for them scoped.
  const S = '.middag-root[data-middag-scope="test"]';
  const PREBUILT_SCOPED = `${S} .hidden,${S}.hidden{display:none !important}`;
  const INPUT = `@layer utilities{
    .hidden{display:none}
    @media (min-width:48rem){ .md\\:flex{display:flex} }
  }
  ${PREBUILT}`;

  it("emits variants after plain utilities", () => {
    const { css } = isolateCss(INPUT, { scope: "test" });
    const plain = css.lastIndexOf(`${S} .hidden`);
    const variant = css.lastIndexOf("md\\:flex");
    expect(plain).toBeGreaterThanOrEqual(0);
    expect(variant).toBeGreaterThan(plain);
  });

  it("leaves nothing of the original stylesheet after the unwrapped block", () => {
    const { css, unwrapped } = isolateCss(INPUT, { scope: "test" });
    expect(unwrapped).toBe(1);
    // The invariant, stated where it can only be met one way: the stylesheet
    // ENDS with the unwrapped block. A consumer bundle appends prebuilt,
    // already-important utilities from this library and react-pro, which this
    // pass cannot see or move; anything it leaves before them loses every tie.
    expect(css.trimEnd().endsWith("}")).toBe(true);
    expect(css).not.toContain(PREBUILT);
    const prebuiltAt = css.lastIndexOf(PREBUILT_SCOPED);
    expect(prebuiltAt).toBeGreaterThanOrEqual(0);
    expect(prebuiltAt).toBeLessThan(css.lastIndexOf("md\\:flex"));
    expect(css.slice(css.lastIndexOf("md\\:flex"))).not.toContain(PREBUILT_SCOPED);
  });
});

describe("isolateCss scopes every rule to the plugin (middag-react#252)", () => {
  const S = '.middag-root[data-middag-scope="local_a"]';
  const run = (css: string) => isolateCss(css, { scope: "local_a" }).css;
  const sel = (css: string) =>
    run(css)
      .split("{")[0]
      .split(",")
      .map((x) => x.trim());

  it("requires a scope and names the option", () => {
    expect(() => isolateCss(".a{}", undefined as never)).toThrow(/`scope` option is required/);
    expect(() => isolateCss(".a{}", { scope: "Bad Scope" })).toThrow(/`scope` option is required/);
  });

  it("moves token blocks from :root into the scoped root", () => {
    expect(sel(":root{--primary:red}")).toEqual([S]);
    expect(sel("@layer theme{:root,:host{--color-primary:red}}").length).toBeGreaterThan(0);
    expect(run("@layer theme{:root,:host{--color-primary:red}}")).toContain(`${S}{`);
  });

  it("keeps the appearance switch global and also reads data-theme on the root", () => {
    expect(sel(".dark{--primary:red}")).toEqual([`.dark ${S}`]);
    expect(sel('[data-theme="dark"]{--primary:red}')).toEqual([
      `[data-theme="dark"] ${S}`,
      `${S}[data-theme="dark"]`,
    ]);
  });

  it("matches a theme class on the root or on a descendant, without raising specificity", () => {
    expect(sel(".theme-classic{--primary:red}")).toEqual([
      `${S}:where(.theme-classic)`,
      `${S} :where(.theme-classic)`,
      `:where(.theme-classic) ${S}`,
    ]);
    expect(sel(".dark .theme-classic{--primary:red}")).toEqual([
      `.dark ${S}:where(.theme-classic)`,
      `.dark ${S} :where(.theme-classic)`,
      `.dark :where(.theme-classic) ${S}`,
    ]);
  });

  it("scopes the library's own rules on .middag-root and is idempotent", () => {
    expect(sel('.middag-root [data-slot="card"][data-slot]{box-shadow:none}')).toEqual([
      `${S} [data-slot="card"][data-slot]`,
    ]);
    const once = run('.middag-root [data-slot="card"]{box-shadow:none}');
    expect(run(once)).toBe(once);
  });

  it("keeps the plugin's rules about the host page global", () => {
    for (const rule of [
      "body.middag-active{overflow:hidden}",
      "body.middag-active #middag-app{position:fixed}",
      "body.middag-active #page-header{display:none}",
      "body.middag-active [data-radix-popper-content-wrapper]{z-index:1100}",
      "html.dark body.x #y{color:red}",
      "body > .foo{margin:0}",
      "html[dir=rtl] .x{left:0}",
      ":root.someclass .x{color:red}",
    ]) {
      expect(run(rule)).toBe(rule);
    }
    // …but a page rule that targets the root still gets the scoped root.
    expect(sel("body.middag-active .middag-root:not(#middag-app){position:static}")).toEqual([
      `body.middag-active ${S}:not(#middag-app)`,
    ]);
  });

  it("keeps a rule preceded by the opt-out comment as written", () => {
    for (const marker of ["/*! middag-isolate: global */", "/* middag-isolate: global */"]) {
      const css = `${marker}\n.host-chrome .x{color:red}\n.y{color:blue}`;
      const out = run(css);
      expect(out).toContain(".host-chrome .x{color:red}");
      expect(out).toContain(`${S} .y{color:blue}`);
    }
  });

  it("scopes a consumer bundle: host page rules stay global, component rules go to the scope", () => {
    const hostSheet = [
      "body.middag-active{overflow:hidden}",
      "body.middag-active #page-header,body.middag-active #page-footer{display:none}",
      ".middag-root .my-card{padding:1rem}",
      ".my-widget{color:red}",
    ].join("\n");
    const out = run(`@layer utilities{.p-4{padding:1rem}}\n${hostSheet}`);
    expect(out).toContain("body.middag-active{overflow:hidden}");
    expect(out).toContain(
      "body.middag-active #page-header,body.middag-active #page-footer{display:none}",
    );
    expect(out).toContain(`${S} .my-card{padding:1rem}`);
    expect(out).toContain(`${S} .my-widget{color:red}`);
    expect(out).toContain(`${S} .p-4`);
  });

  it("leaves keyframe steps alone", () => {
    expect(run("@keyframes k{from{opacity:0}to{opacity:1}}")).toContain("from{opacity:0}");
  });
});
