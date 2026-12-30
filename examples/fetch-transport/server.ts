/** The pages of the example: a list of tasks and the form of a new one, in the memory of Vite. */
import type { IncomingMessage } from "node:http";
import type { PageContract } from "@middag-io/react";
import type { Plugin } from "vite";

const FIRST = [
  { id: 1, title: "Write the guide", owner: "Ana" },
  { id: 2, title: "Answer the mail", owner: "Bia" },
];

type Task = (typeof FIRST)[number];

const list = (tasks: Task[]): PageContract => ({
  version: "2",
  shell: "basic",
  page: {
    key: "tasks",
    title: "Tasks",
    actions: [
      { id: "new", label: "New task", intent: "primary", target: { kind: "link", href: "/new" } },
    ],
  },
  layout: {
    template: "stack",
    regions: {
      content: [
        {
          type: "dense_table",
          key: "tasks",
          data: {
            columns: [
              { key: "title", label: "Title", sortable: true },
              { key: "owner", label: "Owner" },
            ],
            rows: tasks,
          },
          meta: { clientSide: true },
        },
      ],
    },
  },
});

const form = (): PageContract => ({
  version: "2",
  shell: "basic",
  page: { key: "tasks.new", title: "New task" },
  layout: {
    template: "stack",
    regions: {
      content: [
        {
          type: "form_panel",
          key: "task",
          data: {
            action: "/save",
            method: "post",
            values: { title: "", owner: "" },
            errors: {},
            meta: { submitLabel: "Save" },
            schema: [
              { kind: "field", key: "title", component: "text", props: { label: "Title" } },
              { kind: "field", key: "owner", component: "text", props: { label: "Owner" } },
            ],
          },
        },
      ],
    },
  },
});

async function read(request: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  return JSON.parse(body || "{}") as Record<string, unknown>;
}

export function pages(): Plugin {
  const tasks = [...FIRST];

  return {
    name: "example-pages",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        void (async () => {
          const { pathname } = new URL(request.url ?? "/", "http://localhost");

          if (pathname === "/save" && request.method === "POST") {
            const { title, owner } = await read(request);
            if (!title) {
              response.statusCode = 422;
              response.end(JSON.stringify({ errors: { title: "Say what has to be done." } }));
              return;
            }
            tasks.push({
              id: tasks.length + 1,
              title: String(title),
              owner: String(owner ?? ""),
            });
            response.statusCode = 303;
            response.setHeader("Location", "/");
            response.end();
            return;
          }

          if (pathname !== "/" && pathname !== "/new") {
            next();
            return;
          }

          const page = {
            url: pathname,
            props: {
              contract: pathname === "/" ? list(tasks) : form(),
              auth: { id: "1", name: "Ana", capabilities: [] },
              locale: "en",
            },
          };
          response.setHeader("Vary", "Accept");
          if (request.headers.accept?.startsWith("application/json")) {
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify(page));
            return;
          }
          const first = JSON.stringify(page).replaceAll("<", "\\u003c");
          response.setHeader("Content-Type", "text/html");
          response.end(
            await server.transformIndexHtml(
              pathname,
              `<!doctype html><html lang="en"><head><title>Tasks</title></head><body>
<div id="app" class="middag-root"></div>
<script id="page" type="application/json">${first}</script>
<script type="module" src="/main.tsx"></script></body></html>`,
            ),
          );
        })().catch(next);
      });
    },
  };
}
