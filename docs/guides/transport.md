# The Connector

The components of `@middag-io/react` open pages, send forms and load parts of a page again. They ask a **transport** for that, and never know who carries the visits. A connector is the object that does it. For Moodle and WordPress it is Inertia, in a package of its own: `@middag-io/react-inertia`.

## The entry file with Inertia {#inertia}

```bash
npm install @middag-io/react @middag-io/react-inertia @inertiajs/core @inertiajs/react react react-dom
```

`@middag-io/react-inertia` always has the version of `@middag-io/react`. Upgrade the two together.

```tsx
import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import { I18nProvider, ProgressProvider, registerDefaults } from '@middag-io/react';
import { connect, InertiaProvider } from '@middag-io/react-inertia/moodle'; // or /wordpress

registerDefaults();
connect(); // [!code ++]

createInertiaApp({
    resolve: (name) => resolvePage(name),
    setup({ el, App, props }) {
        createRoot(el).render(
            <ProgressProvider>
                <App {...props}>
                    {({ Component, props: pageProps, key }) => (
                        <InertiaProvider> {/* [!code ++] */}
                            <I18nProvider>
                                <Component key={key} {...pageProps} />
                            </I18nProvider>
                        </InertiaProvider> {/* [!code ++] */}
                    )}
                </App>
            </ProgressProvider>,
        );
    },
});
```

- **`connect()` comes before `createInertiaApp()`.** It makes Inertia the transport, says how the host marks its top bar and its dark mode, and watches the back and forward buttons.
- **`<InertiaProvider>` goes inside `<App>`,** and what reads the page goes inside it: `I18nProvider`, `AuthProvider`, `FlashProvider`, `ScopeProvider` and the pages. `ProgressProvider` may stay outside.

Your own pages may go on importing `usePage`, `Link`, `useForm` and `router` from Inertia.

## Coming from 2.0.0-rc.4 or before {#upgrade}

| Before | Now |
|---|---|
| `@inertiajs/core` and `@inertiajs/react` were peers of `@middag-io/react` | they are peers of `@middag-io/react-inertia`; add that package |
| nothing to call in the entry file | `connect()` and `<InertiaProvider>`, as above. Without them, the first component that reads the page says what is missing |
| `InertiaErrorReporter` | `TransportErrorReporter`. The context it reports has `component: "transport"` |
| the top bar and the dark mode of Moodle and WordPress were known by name | they come from `connect()`. A host with no entry of its own calls `describeHostPage()`, or marks its top bar with `data-host-header` |
| `isolated` development with Vite aliases that replace `@inertiajs/*` | the components do not import it any more: give a small transport of yours to `<TransportProvider>`, as `demo/adapters/transport.ts` does |

A `delete` bulk action of a table now sends the selected ids, as the other methods do.

## Asking before the page is left {#leaving}

```tsx
import { router } from '@middag-io/react';

useEffect(
    () =>
        router.on('before', ({ url, method, partial }) => {
            if (partial || method !== 'get' || !changed) return;
            return window.confirm('Leave without saving?');
        }),
    [changed],
);
```

A listener that returns `false` stops the visit. It is asked for a link, for `router.visit()` and for the back and forward buttons. A prefetch does not ask. `partial` is true when only a part of the page loads again.

When the back button is refused, the page stays with what was typed. A browser that has the [Navigation API](https://developer.mozilla.org/docs/Web/API/Navigation_API) keeps its history as it was. An older browser cannot say which way the button went, so the page that stayed becomes a new entry: the back button works as before, and the pages ahead, that the forward button would open, are gone.

Closing the tab or following a link of the host is not a visit: use `beforeunload` for them.

## A connector of your own {#custom}

A connector is an object with the shape of `Transport`. It needs no React:

```ts
import type { Transport } from '@middag-io/react';

export const transport: Transport = {
    visit(url, options) { /* open or send, then give the new page */ },
    reload(options) { /* the current page again, or only the props of `options.only` */ },
    on(event, listener) { /* …; returns the function that removes it */ },
    // Optional:
    prefetch(url) {},
    remember(key, value) {},
    restore(key) {},
};
```

`<TransportProvider>` gives it to the components, with the page on the screen:

```tsx
<TransportProvider transport={transport} page={{ props, url }}>
    <I18nProvider>
        <ContractPage contract={props.contract} />
    </I18nProvider>
</TransportProvider>
```

What the components expect of it:

- **`preserveState`** keeps the page mounted. `router.post`, `put`, `patch` and `delete` ask for it by default, so a refused save never loses what was typed.
- **`onError`** gets the errors by field when the server refuses the values, and **`onFinish`** is always the last call.
- **`reload` with `only`** puts the new props in the page, keeps it mounted, and does not stop another visit.
- **`signal`** stops the visit when it is aborted. The polling of a block needs it.
- **the events** are `before`, `start`, `finish`, `navigate`, `httpException` and `networkError`. The types say what each one carries.
- **props left for later** (`block.deferred`) are loaded by the connector right after the page. The components wait until they are there.

[`examples/fetch-transport`](https://github.com/middag-io/middag-react/tree/main/examples/fetch-transport) in the repository is a whole one, over the browser's `fetch` and `history`: a table, a form, and about 200 lines of connector.
