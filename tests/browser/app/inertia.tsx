import "../../../demo/tailwind.css";

import { createRoot } from "react-dom/client";
import { http } from "@inertiajs/core";
import { createInertiaApp, router as inertiaRouter } from "@inertiajs/react";
import { BasicShell, registerDefaults, registerShell, setSessionNotice } from "@middag-io/react";
import { connect, InertiaProvider, inertiaTransport } from "@middag-io/react-inertia/wordpress";

import { Page } from "./Page";

declare global {
  interface Window {
    inertiaRouter: typeof inertiaRouter;
    inertiaHttp: typeof http;
    /** The one that carries the requests before this library does anything. */
    inertiaClient: ReturnType<typeof http.getClient>;
  }
}

registerDefaults();
// Only a test that gives the time in the address has it.
setSessionNotice({
  leaveAfterMinutes: Number(new URLSearchParams(window.location.search).get("leaveAfter") ?? 0),
});
registerShell("basic", BasicShell);
connect();
window.transport = inertiaTransport;
window.inertiaRouter = inertiaRouter;
window.inertiaHttp = http;
window.inertiaClient = http.getClient();
inertiaRouter.on("before", ({ detail: { visit } }) => {
  if (visit.method !== "get") visit.headers["X-CSRF-Token"] = window.csrfToken ?? "";
});

void createInertiaApp({
  page: JSON.parse(document.getElementById("page")!.textContent!),
  progress: false,
  resolve: () => Page,
  setup({ el, App, props }) {
    createRoot(el!).render(
      <App {...props}>
        {({ Component, props: pageProps, key }) => (
          <InertiaProvider>
            <Component key={key} {...pageProps} />
          </InertiaProvider>
        )}
      </App>,
    );
  },
});
