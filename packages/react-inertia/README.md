# @middag-io/react-inertia

The [Inertia](https://inertiajs.com) connector of
[`@middag-io/react`](https://github.com/middag-io/middag-react). The components of
that package open pages, send forms and load parts again through a *transport*,
and this package is the one for hosts that answer with Inertia.

It has the same version as `@middag-io/react`. Install the two together:

```bash
npm install @middag-io/react@rc @middag-io/react-inertia@rc @inertiajs/core @inertiajs/react react react-dom
```

## The entry file

```tsx
import { createInertiaApp } from "@inertiajs/react";
import { createRoot } from "react-dom/client";
import {
  ContractPage,
  I18nProvider,
  ProgressProvider,
  registerDefaults,
  registerMountElement,
  TransportErrorReporter,
  usePage,
  type PageContract,
} from "@middag-io/react";
import { connect, InertiaProvider } from "@middag-io/react-inertia/moodle"; // or /wordpress
import "@middag-io/react/style.css";

registerDefaults();
connect(); // before createInertiaApp()

function Page() {
  const { props } = usePage<{ contract: PageContract }>();
  return <ContractPage contract={props.contract} />;
}

createInertiaApp({
  resolve: () => Page,
  setup({ el, App, props }) {
    el.classList.add("middag-root"); // without it a theme of yours has the colors of `classic`
    registerMountElement(el); // scopes portals and dark mode; it does not add the class
    createRoot(el).render(
      <ProgressProvider>
        <App {...props}>
          {({ Component, props: pageProps, key }) => (
            <InertiaProvider>
              <I18nProvider>
                <TransportErrorReporter>
                  <Component key={key} {...pageProps} />
                </TransportErrorReporter>
              </I18nProvider>
            </InertiaProvider>
          )}
        </App>
      </ProgressProvider>,
    );
  },
});
```

`InertiaProvider` goes inside `<App>`, and every provider of `@middag-io/react`
that reads the page (`I18nProvider`, `AuthProvider`, `FlashProvider`,
`ScopeProvider`) goes inside it.

## What an entry does

| Export | What it is |
|---|---|
| `connect()` | sets Inertia as the transport, says how this host marks its top bar and its dark mode, and asks before the back and forward buttons leave the page. Returns the function that stops the last one |
| `InertiaProvider` | gives the page of Inertia to the components |
| `inertiaTransport` | the connector itself, for an app that sets it by hand |

The two entries differ only in what they know of the host: `moodle` finds the
navbar and the dark modes of Boost and Moove, and `wordpress` the admin bar and
the dark mode of its plugins.

## The question before leaving

```ts
import { router } from "@middag-io/react";

const off = router.on("before", ({ url, method, partial }) => {
  if (method === "get" && !partial && somethingNotSaved()) return confirm("Leave this page?");
});
```

It is asked for a link and for the back and forward buttons. When the answer is
no, the page stays with what was typed. In a browser that has the Navigation API
the history stays as it was. In an older one the page that stayed becomes a new
entry: the back button works as before, and the pages ahead, that the forward
button would open, are gone. Closing the tab is `beforeunload`, as in any page.
