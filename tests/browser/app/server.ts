/**
 * The host of the browser tests: the same pages for two connectors, under `/i`
 * for Inertia and `/f` for the connector of examples/fetch-transport. What each
 * test needs to know of the requests is at `/log`.
 */
import {
  createServer as createHttpServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createServer, type Plugin, type ViteDevServer } from "vite";

const REPO = path.resolve(import.meta.dirname, "../../..");
const APP = import.meta.dirname;

type Kind = "i" | "f";
type Block = Record<string, unknown>;

const contract = (key: string, title: string, content: Block[]) => ({
  version: "2",
  shell: "basic",
  page: { key, title },
  layout: { template: "stack", regions: { content } },
});

const links = (key: string, ...items: [string, string][]): Block => ({
  type: "link_list",
  key,
  data: { items: items.map(([label, href]) => ({ label, href })) },
});

const metric = (key: string, more: Block = {}): Block => ({
  type: "metric_card",
  key,
  data: { label: key, value: "" },
  ...more,
});

/** The address of the other site, when a test has one. */
let elsewhere = "https://other.example/";

/** Who is signed in. With "absent" the site never says it. */
let person = "1";

const PAGES: Record<string, (base: string, ticks: number) => unknown> = {
  "": (base) =>
    contract("list", "List page", [
      links("menu", ["New", `${base}/new`], ["Other", `${base}/other`], ["Poll", `${base}/poll`]),
      metric("late", { deferred: true, meta: { lazyProp: "late" } }),
      links(
        "tall",
        ...Array.from({ length: 90 }, (_, n): [string, string] => [`line ${n}`, `${base}/other`]),
      ),
      metric("below", { meta: { lazyProp: "below", whenVisible: true } }),
    ]),
  other: (base) => ({
    ...contract("other", "Other page", [
      links(
        "menu",
        ["New", `${base}/new`],
        ["Broken", `${base}/broken`],
        ["Lost", `${base}/lost`],
        ["Away", `${base}/away`],
      ),
      links("elsewhere", ["Elsewhere", elsewhere]),
    ]),
    // The other site of a test is a server of this machine, with no https.
    allowedLinks: { origins: [new URL(elsewhere).origin] },
  }),
  poll: (_, ticks) =>
    contract("poll", "Poll page", [
      { ...metric("ticks"), data: { label: "ticks", value: `tick ${ticks}` } },
      {
        type: "dense_table",
        key: "table",
        data: { columns: [{ key: "name", label: "Name" }], rows: [{ id: 1, name: "row" }] },
        meta: { clientSide: true },
        poll: { endpoint: "", intervalMs: 300, pauseWhenHidden: true },
      },
    ]),
  edit: (base, ticks) => {
    const [form, menu] = (PAGES.new!(base, 0) as ReturnType<typeof contract>).layout.regions
      .content;
    return contract("edit", "Edit page", [
      {
        ...form,
        data: {
          ...(form!.data as Block),
          action: `${base}/save-edit`,
          // Another one each time, as when somebody else saves.
          values: { title: `saved ${ticks}` },
        },
      },
      menu!,
      ...(PAGES.poll!(base, ticks) as ReturnType<typeof contract>).layout.regions.content,
    ]);
  },
  new: (base) =>
    contract("form", "Form page", [
      {
        type: "form_panel",
        key: "form",
        data: {
          action: `${base}/save`,
          method: "post",
          values: {},
          errors: {},
          meta: { submitLabel: "Save" },
          schema: [
            { kind: "field", key: "title", component: "text", props: { label: "Title" } },
            { kind: "field", key: "paper", component: "file", props: { label: "Paper" } },
          ],
        },
      },
      links("menu", ["Other", `${base}/other`]),
    ]),
};

// Two forms: the answer to the first one is a page of another site.
PAGES.pay = (base) => {
  const [form, menu] = (PAGES.new!(base, 0) as ReturnType<typeof contract>).layout.regions.content;
  const named = (key: string) => ({
    ...form,
    key,
    data: {
      ...(form!.data as Block),
      action: `${base}/save-pay`,
      meta: { submitLabel: `Save ${key}` },
      schema: [{ kind: "field", key: "title", component: "text", props: { label: key } }],
    },
  });
  return contract("pay", "Pay page", [named("first"), named("second"), menu!]);
};

// The same two forms, and the answer to a save is another page of the app.
PAGES.both = (base) => {
  const page = PAGES.pay!(base, 0) as ReturnType<typeof contract>;
  const [first, second, menu] = page.layout.regions.content;
  const to = (form: Block) => ({
    ...form,
    data: { ...(form.data as Block), action: `${base}/save-both` },
  });
  return contract("both", "Both page", [to(first!), to(second!), menu!]);
};

// And a table that updates by itself, which is sent to another page while a save is on its way.
PAGES.busy = (base) => {
  const [first, second, menu] = (PAGES.pay!(base, 0) as ReturnType<typeof contract>).layout.regions
    .content;
  const table = (PAGES.poll!(base, 0) as ReturnType<typeof contract>).layout.regions.content[1];
  const to = (form: Block) => ({
    ...form,
    data: { ...(form.data as Block), action: `${base}/save-busy` },
  });
  return contract("busy", "Busy page", [to(first!), to(second!), menu!, table!]);
};

// The same page, and its session ends when a test says so.
PAGES.guarded = (base) => {
  const page = PAGES.busy!(base, 0) as ReturnType<typeof contract>;
  const content = page.layout.regions.content.map(({ data, ...block }) => ({
    ...block,
    data: {
      ...(data as Block),
      ...(block.type === "form_panel" ? { action: `${base}/save-guarded` } : {}),
      ...(block.type === "dense_table"
        ? {
            rows: [{ id: 1, name: `row of ${person}` }],
            rowActions: [
              {
                id: "open",
                label: "Open",
                intent: "secondary",
                target: { kind: "panel", endpoint: `${base}/panel` },
              },
            ],
          }
        : {}),
    },
  }));
  // What asks the server with no connector: this field, and the panel of the row.
  const search = { label: "who", autocompleteHref: `${base}/people`, autocompleteMinChars: 1 };
  (content[1]!.data as unknown as { schema: Block[] }).schema.push({
    kind: "field",
    key: "who",
    component: "entity_picker",
    props: search,
  });
  return contract("guarded", "Guarded page", content);
};

// And two parts that Inertia loads later by itself, each one in a request of its own.
PAGES.groups = (base) => {
  const page = PAGES.both!(base, 0) as ReturnType<typeof contract>;
  return contract("groups", "Groups page", [
    ...page.layout.regions.content,
    metric("late", { deferred: true, meta: { lazyProp: "late" } }),
    metric("below", { deferred: true, meta: { lazyProp: "below" } }),
  ]);
};

PAGES.tabs = (base) => {
  const page = PAGES.pay!(base, 0) as ReturnType<typeof contract>;
  const [first, second, menu] = page.layout.regions.content;
  const [table] = (
    PAGES.poll!(base, 0) as ReturnType<typeof contract>
  ).layout.regions.content.slice(1);
  const chart = {
    type: "chart",
    key: "chart",
    data: {
      chartType: "bar",
      categoryKey: "month",
      series: [{ key: "value", label: "Sales" }],
      data: [
        { month: "Jan", value: 1 },
        { month: "Feb", value: 2 },
      ],
    },
  };
  return contract("tabs", "Tabs page", [
    {
      type: "tabs",
      key: "tabs",
      data: {
        tabs: [
          { id: "a", label: "Tab A", blocks: [first, table, chart] },
          { id: "b", label: "Tab B", blocks: [second] },
        ],
      },
    },
    menu!,
  ]);
};

// What is a character: the same answer as the one of the server.
PAGES.text = (base) => {
  const text = (key: string, more: Block) => ({
    kind: "field",
    key,
    component: "text",
    props: { label: key, ...more },
  });
  return contract("text", "Text page", [
    {
      type: "form_panel",
      key: "text",
      data: {
        action: `${base}/save`,
        method: "post",
        values: {},
        errors: {},
        meta: { submitLabel: "Save" },
        schema: [
          text("name", { validation: { pattern: "\\p{L}+", patternMessage: "ONLY LETTERS" } }),
          text("most", { validation: { maxLength: 15 } }),
          text("least", { validation: { minLength: 2 } }),
          text("one", {
            visibleWhen: { field: "name", operator: "matches", value: "^[\\p{L}\\u{1F600}]$" },
          }),
        ],
      },
    },
  ]);
};

// A form in each tab, and the answer to a save waits for the test.
PAGES["slow-tabs"] = (base) => {
  const page = PAGES.tabs!(base, 0) as ReturnType<typeof contract>;
  const [tabs, menu] = page.layout.regions.content;
  const [a, b] = (tabs!.data as { tabs: { blocks: Block[] }[] }).tabs;
  const form = a!.blocks[0]!;
  const slow = {
    ...form,
    title: "My form",
    data: { ...(form.data as Block), action: `${base}/save-tabs` },
  };
  const both = [{ ...a, blocks: [slow] }, b];
  return contract("tabs", "Tabs page", [{ ...tabs, data: { tabs: both } }, menu!]);
};

// Each row is deleted after a question, and the page comes back without it.
let deleted: number[] = [];
PAGES.rows = (base) =>
  contract("rows", "Rows page", [
    {
      type: "dense_table",
      key: "table",
      data: {
        columns: [{ key: "name", label: "Name" }],
        rows: Array.from({ length: 6 }, (_, n) => ({ id: n + 1, name: `row ${n + 1}` })).filter(
          ({ id }) => !deleted.includes(id),
        ),
        rowActions: [
          {
            id: "delete",
            label: "Delete",
            intent: "danger",
            target: { kind: "request", endpoint: `${base}/delete-row?id={id}`, method: "post" },
            confirmation: { title: "Delete it?", message: "It goes away.", intent: "danger" },
          },
        ],
      },
      meta: { clientSide: true },
    },
  ]);

PAGES.tags = () =>
  contract("tags", "Tags page", [
    {
      type: "form_panel",
      key: "tags",
      data: {
        action: "/tags",
        method: "post",
        values: { tags: ["one", "two"] },
        errors: {},
        meta: {},
        schema: [{ kind: "field", key: "tags", component: "tags", props: { label: "Tags" } }],
      },
    },
  ]);
// A title and a subtitle that do not fit the header of a phone.
PAGES.long = () => ({
  ...contract("long", "Long page", []),
  page: {
    key: "long",
    title: "Everything that the whole school has to do before the end of the term",
    subtitle: "The tasks of every course, of every class and of every person, late ones first",
  },
});

PAGES.slow = PAGES.other!;
PAGES["slow-poll"] = PAGES.poll!;
PAGES["silent-poll"] = PAGES.poll!;

const LAZY: Record<string, unknown> = {
  late: { label: "Late", value: "ARRIVED-LATE" },
  below: { label: "Below", value: "ARRIVED-BELOW" },
};

interface Entry {
  path: string;
  only: string;
  prefetch: boolean;
  type: string;
  /** The body as text, for the small ones; else its size. */
  body: string;
}

async function bodyOf(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** One field of a multipart or JSON body: enough for the pages here. */
function titleOf(body: string): string {
  if (body.startsWith("{")) return String((JSON.parse(body) as { title?: string }).title ?? "");
  return /name="title"\r\n\r\n([^\r]*)/.exec(body)?.[1] ?? "";
}

function host(): Plugin {
  const log: Entry[] = [];
  let ticks = 0;
  /** Of the site. A page of another one is told to load again. */
  let version = "1";
  let refused: Record<string, string> | null = null;
  /** The saves of the busy page that were not answered yet. */
  let saving = 0;
  /** What lets each one of them be answered: a test does it, and not a clock. */
  const letGo: (() => void)[] = [];
  /** How the guarded page sends the person to another one, after its session ended. */
  let ended: "" | "redirect" | "load" | "html" = "";
  /** Each sign-in has its own. */
  let token = 1;
  /** What the guarded page does with the question about who is signed in. */
  let check: "" | "broken" | "slow" = "";
  /** What was saved, and in the name of whom. */
  let saved: { title: string; person: string }[] = [];

  async function answer(
    server: ViteDevServer,
    kind: Kind,
    name: string,
    request: IncomingMessage,
    response: ServerResponse,
  ) {
    const base = `/${kind}`;
    const ask = (header: string) => String(request.headers[header] ?? "");
    const only = ask("x-inertia-partial-data") || ask("x-only");
    const body = (await bodyOf(request)).toString("latin1");
    log.push({
      path: request.url ?? "",
      only,
      prefetch: ask("purpose") === "prefetch",
      type: ask("content-type").split(";")[0] ?? "",
      body: body.length < 2000 ? body : String(body.length),
    });

    if (name === "people" || name === "panel") {
      const said = person;
      const asks = new URL(request.url ?? "", "http://localhost").searchParams;
      if (asks.get("q") === "slow") await new Promise<void>((done) => letGo.push(done));
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify(
          name === "people"
            ? [{ id: said, label: `result of ${said}` }]
            : { title: `panel of ${said}`, schema: [], values: {} },
        ),
      );
      return;
    }
    if (name === "lost") {
      request.socket.destroy();
      return;
    }
    if (name === "broken") {
      response.statusCode = 500;
      response.end("broken");
      return;
    }
    if (name === "slow-poll") {
      if (only) ticks += 1;
      else ticks = 0;
      // More than the interval of the page.
      if (only) await new Promise((done) => setTimeout(done, 700));
    }
    // It never answers for a part of the page.
    if (name === "silent-poll" && only) return;
    if (name === "slow") await new Promise((done) => setTimeout(done, 1000));
    const old = ask("x-inertia-version");
    if (old && old !== version && request.method === "GET") {
      response.statusCode = 409;
      response.setHeader("X-Inertia-Location", `http://${request.headers.host}${request.url}`);
      response.end();
      return;
    }
    if (name === "sent-on") {
      response.statusCode = 303;
      response.setHeader("Location", `${base}/other`);
      response.end();
      return;
    }
    if (name === "away") {
      response.statusCode = 303;
      response.setHeader("Location", elsewhere);
      response.end();
      return;
    }
    if (name === "save-pay") {
      // Also for a session that ended, and there nothing was saved.
      const [place, accepted] =
        kind === "i" ? ["X-Inertia-Location", "X-Middag-Accepted"] : ["X-Full-Load", "X-Accepted"];
      const title = titleOf(body);
      response.statusCode = 409;
      response.setHeader(
        place!,
        title === "here" ? `http://${request.headers.host}${base}/pay` : elsewhere,
      );
      if (title !== "expired") response.setHeader(accepted!, "1");
      response.end();
      return;
    }
    if (name === "delete-row") {
      deleted.push(Number(new URL(request.url ?? "", "http://localhost").searchParams.get("id")));
      response.statusCode = 303;
      response.setHeader("Location", `${base}/rows`);
      response.end();
      return;
    }
    if (name === "rows" && !ask("x-inertia") && !ask("accept").startsWith("application/json")) {
      deleted = [];
    }
    const isPage = ask("x-inertia") || ask("accept").startsWith("application/json");
    if (name === "busy" && saving > 0 && isPage) {
      response.statusCode = 303;
      response.setHeader("Location", `${base}/other`);
      response.end();
      return;
    }
    if (name === "sign-in") {
      response.setHeader("Content-Type", "text/html");
      response.end("<!doctype html><title>Sign in</title><h1>Sign in</h1>");
      return;
    }
    if ((name === "guarded" && ended && isPage) || (name === "save-guarded" && ended)) {
      response.statusCode = ended === "load" ? 409 : 303;
      const header = kind === "i" ? "X-Inertia-Location" : "X-Full-Load";
      response.setHeader(
        ended === "load" ? header : "Location",
        `${base}/${ended === "html" ? "sign-in" : "other"}`,
      );
      response.end();
      return;
    }
    if (name === "guarded" && only.includes("auth") && check) {
      if (check === "slow") await new Promise<void>((done) => letGo.push(done));
      else {
        response.statusCode = 500;
        response.end("broken");
        return;
      }
    }
    if (name === "save-guarded") {
      if (ask("x-csrf-token") !== `token-${token}`) {
        response.statusCode = 403;
        response.end("old token");
        return;
      }
      saved.push({ title: titleOf(body), person });
      response.statusCode = 303;
      response.setHeader("Location", `${base}/guarded`);
      response.end();
      return;
    }
    if (name === "save-busy" || name === "save-tabs") {
      saving += 1;
      await new Promise<void>((done) => letGo.push(done));
      saving -= 1;
    }
    if (["save", "save-edit", "save-both", "save-busy", "save-tabs"].includes(name)) {
      const stays = titleOf(body) === "again";
      const bad = !stays && titleOf(body) !== "good";
      if (bad && kind === "f") {
        response.statusCode = 422;
        response.end(JSON.stringify({ errors: { title: "REFUSED" } }));
        return;
      }
      refused = bad ? { title: "REFUSED" } : null;
      response.statusCode = 303;
      response.setHeader(
        "Location",
        name === "save-edit"
          ? `${base}/edit`
          : bad || stays
            ? `${base}/${{ "save-both": "both", "save-busy": "busy", "save-tabs": "slow-tabs" }[name] ?? "new"}`
            : base,
      );
      response.end();
      return;
    }

    if (name === "edit") ticks += 1;
    if (name === "poll" && !only) ticks = 0;
    if (name === "poll" && only) {
      ticks += 1;
      // The second one never ends by itself: the polling must go on without it.
      if (ticks === 2) await new Promise((done) => request.socket.once("close", done));
    }

    const shared: Record<string, unknown> = {
      contract: PAGES[name]!(base, ticks),
      auth: person === "none" ? null : { id: person, name: `Person ${person}`, capabilities: [] },
      csrfToken: `token-${token}`,
      theme: { appearance: "light", strings: {} },
      flash: {},
      locale: "en",
      scope: {},
      errors: refused ?? {},
    };
    if (person === "absent") delete shared.auth;
    if (!only) refused = null;
    const props = only
      ? { errors: {}, ...Object.fromEntries(only.split(",").map((k) => [k, LAZY[k] ?? shared[k]])) }
      : shared;
    const later = only ? null : ({ "": ["late"], groups: ["late", "below"] }[name] ?? null);
    const page = {
      component: "Page",
      props,
      url: request.url,
      ...(kind === "i"
        ? {
            version,
            ...(later
              ? { deferredProps: Object.fromEntries(later.map((one) => [one, [one]])) }
              : {}),
          }
        : later
          ? { later }
          : {}),
    };

    response.setHeader("Vary", "Accept, X-Inertia");
    if (ask("x-inertia") || ask("accept").startsWith("application/json")) {
      response.setHeader("Content-Type", "application/json");
      if (kind === "i") response.setHeader("X-Inertia", "true");
      response.end(JSON.stringify(page));
      return;
    }
    response.setHeader("Content-Type", "text/html");
    response.end(
      await server.transformIndexHtml(
        request.url ?? "/",
        `<!doctype html><html lang="en"><head><title>Test</title></head><body>
<nav id="wpadminbar" style="height:32px"></nav>
<div id="app" class="middag-root"></div>
<script id="page" type="application/json">${JSON.stringify(page)}</script>
<script type="module" src="/${kind === "i" ? "inertia" : "fetch"}.tsx"></script></body></html>`,
      ),
    );
  }

  return {
    name: "browser-test-host",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url ?? "/", "http://localhost");
        if (pathname === "/log") {
          response.end(JSON.stringify(log.splice(0)));
          return;
        }
        if (pathname === "/answer-saves") {
          letGo.splice(0).forEach((go) => go());
          response.end();
          return;
        }
        if (pathname === "/saved") {
          response.end(JSON.stringify(saved));
          return;
        }
        if (pathname.startsWith("/check/")) {
          check = pathname.slice("/check/".length).replace("good", "") as typeof check;
          response.end();
          return;
        }
        if (pathname.startsWith("/person/")) {
          person = pathname.slice("/person/".length);
          token += 1;
          ended = "";
          response.end();
          return;
        }
        if (pathname === "/session/new") {
          [ended, person, check, saved] = ["", "1", "", []];
          response.end();
          return;
        }
        if (pathname.startsWith("/session/")) {
          ended = pathname.slice("/session/".length).replace("on", "") as typeof ended;
          response.end();
          return;
        }
        if (pathname.startsWith("/publish/")) {
          version = pathname.slice("/publish/".length);
          response.end();
          return;
        }
        const [, kind, name = ""] = /^\/(i|f)(?:\/([\w-]+))?$/.exec(pathname) ?? [];
        if (!kind) {
          next();
          return;
        }
        answer(server, kind as Kind, name, request, response).catch(next);
      });
    },
  };
}

/**
 * Another site, that lets every page ask it anything, and says what it was asked.
 * It is the one of the link "Elsewhere".
 */
export async function serveOther(): Promise<{
  url: string;
  asked: Asked[];
  close: () => Promise<void>;
}> {
  const asked: Asked[] = [];
  const server = createHttpServer((request, response) => {
    if (request.url !== "/favicon.ico") {
      asked.push({
        method: request.method ?? "",
        path: request.url ?? "",
        headers: request.headers,
      });
    }
    response.setHeader("Access-Control-Allow-Origin", request.headers.origin ?? "*");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE");
    response.setHeader(
      "Access-Control-Allow-Headers",
      request.headers["access-control-request-headers"] ?? "*",
    );
    response.setHeader("Content-Type", "text/html");
    response.end("<h1>Another site</h1>");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  elsewhere = `http://127.0.0.1:${(server.address() as AddressInfo).port}/there`;
  return {
    url: elsewhere,
    asked,
    close: () => new Promise((done) => server.close(() => done())),
  };
}

export interface Asked {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
}

/** Starts the pages, or the example of the repository, on a free port. */
export async function serve(
  root: string = APP,
  plugins: Plugin[] = [host()],
): Promise<{ url: string; close: () => Promise<void> }> {
  const server = await createServer({
    configFile: false,
    root,
    logLevel: "error",
    cacheDir: path.join(REPO, "node_modules/.vite-browser", path.basename(root)),
    plugins: [react(), tailwindcss(), ...plugins],
    // There is no index.html to read: without this Vite finds the packages one
    // by one and loads the page again each time.
    optimizeDeps: { entries: ["*.tsx"] },
    resolve: {
      alias: [
        { find: /^@middag-io\/react$/, replacement: path.join(REPO, "src/index.ts") },
        {
          find: /^@middag-io\/react-inertia\/(.*)$/,
          replacement: path.join(REPO, "packages/react-inertia/src/$1.ts"),
        },
        { find: /^@\/(.*)$/, replacement: path.join(REPO, "src/$1") },
      ],
    },
    server: { host: "127.0.0.1", port: 0, hmr: false, fs: { allow: [REPO] } },
  });
  await server.listen();
  const url = server.resolvedUrls?.local[0];
  if (!url) throw new Error("The test server has no address.");
  return { url: url.replace(/\/$/, ""), close: () => server.close() };
}
