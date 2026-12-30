import "../../../demo/tailwind.css";

import { createRoot } from "react-dom/client";
import { createInertiaApp } from "@inertiajs/react";
import { BasicShell, registerDefaults, registerShell } from "@middag-io/react";
import { connect, InertiaProvider, inertiaTransport } from "@middag-io/react-inertia/wordpress";

import { Page } from "./Page";

registerDefaults();
registerShell("basic", BasicShell);
connect();
window.transport = inertiaTransport;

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
