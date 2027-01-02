# The Connector

The components of `@middag-io/react` open pages, send forms and load parts of a page again. They ask a **transport** for that, and never know who carries the visits. A connector is the object that does it. For Moodle and WordPress it is Inertia, in a package of its own: `@middag-io/react-inertia`.

## The entry file with Inertia {#inertia}

```bash
npm install @middag-io/react@rc @middag-io/react-inertia@rc @inertiajs/core @inertiajs/react react react-dom
```

`@middag-io/react-inertia` always has the version of `@middag-io/react`. Upgrade the two together.

```tsx
// main.tsx
import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import {
    ContractPage,
    I18nProvider,
    ProgressProvider,
    registerDefaults,
    registerMountElement,
    TransportErrorReporter,
    usePage,
    type PageContract,
} from '@middag-io/react';
import { connect, InertiaProvider } from '@middag-io/react-inertia/moodle'; // or /wordpress
import '@middag-io/react/style.css';

registerDefaults();
connect();

// One component draws every page: the backend says what is on it, in the contract.
function Page() {
    const { props } = usePage<{ contract: PageContract }>();
    return <ContractPage contract={props.contract} />;
}

createInertiaApp({
    resolve: () => Page,
    setup({ el, App, props }) {
        el.classList.add('middag-root'); // without it a theme of yours has the colors of `classic`
        registerMountElement(el);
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

- **`connect()` comes before `createInertiaApp()`.** It makes Inertia the transport, says how the host marks its top bar and its dark mode, and watches the back and forward buttons.
- **`<InertiaProvider>` goes inside `<App>`,** and what reads the page goes inside it: `I18nProvider`, `AuthProvider`, `FlashProvider`, `ScopeProvider` and the pages. `ProgressProvider` may stay outside.
- **`<TransportErrorReporter>` says when a request is lost** or the server answers with an error. Without it the person sees nothing. It goes inside `I18nProvider`.
- **The element you mount into has `class="middag-root"`,** put by your server or, as above, by the entry file. Outside it only `classic` and `middag` have their colors: [a theme that you register](theme.md#register-a-theme) looks like `classic`. `registerMountElement(el)` does not add the class.

### A host that is neither Moodle nor WordPress {#other-host}

Take either entry, and call `describeHostPage()` right after `connect()`. It replaces what the entry knows of its host, the top bar and the signs of dark mode, with what yours has. With `{}`, nothing of the other host stays. The top bar is measured after `initHostHeaderHeight()`, and the signs of dark mode count while the appearance is `system`, as when the server sends `theme.appearance: 'system'`.

```ts
import { describeHostPage, initHostHeaderHeight } from '@middag-io/react';
import { connect } from '@middag-io/react-inertia/moodle';

connect();
describeHostPage({ header: ['#my-top-bar'], dark: { classes: ['my-dark'] } });
initHostHeaderHeight(); // measures the top bar, into --host-header-height
```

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

## What was typed is not lost {#leaving}

The forms of the library already ask before a text that was not saved is lost: by a link, by the back and forward buttons, by closing the page, and by closing the side panel or the dialog that the form is in. With nothing changed, or changed and put back, nothing asks. A form of your own says the same with one hook:

```tsx
import { router, UnsavedChangesDialog, useUnsavedChanges } from '@middag-io/react';

function Notes({ first, close }) {
    const [saved, setSaved] = useState(first);
    const [text, setText] = useState(first);
    const unsaved = useUnsavedChanges(text !== saved);
    const save = () =>
        router.post('/notes', { text }, {
            onSuccess: () => setSaved(text),
            onAccepted: () => unsaved.accepted(() => setSaved(text)),
        });
    return (
        <>
            <textarea value={text} onChange={(event) => setText(event.target.value)} />
            <button onClick={() => unsaved.save(save)}>Save</button>
            <button onClick={() => unsaved.ask(close)}>Close</button>
            <UnsavedChangesDialog unsaved={unsaved} />
        </>
    );
}
```

- **`save`** sends the save of this form, which asks nothing. Call `router` inside it, and not after an `await`: only the visit that starts there is the save.
- **`accepted`** goes in `onAccepted`, for a save whose answer is a page that only the browser opens, such as a payment page. It makes what was sent the saved text before the browser leaves. The text of another form of the screen still asks. It also comes when the person stays on the page, in the question about another form. See [the answer that is a full load](#full-load).
- **`ask`** is for what takes the form away and stays on the page. **`leave`** is for what goes to another page.

While something is typed:

- **What updates by itself goes on.** The polling of a block does not stop, also for who leaves the screen open with half a text. Only [the notice of a session](#session) stops it. In a form, a field that the person changed keeps its text, the one where the cursor is does not change until they leave it, and the others take the new value. After a save that the server took, the form takes all the values of the server, except what was typed after the button was pressed.
- **The save of another form asks, when its answer is another page.** The question comes after the server took the save and before anything changes on the screen: "Stay here" keeps the page, with the first form saved, and "Leave" opens the next page. With "Stay here", a message that came with that page, such as "Saved", is not shown. When the answer is the same page, or the values were refused, nothing is asked and the text stays.
- **A new version of the site does not load the page again.** A notice stays on the screen, with a button to do it. When the text is saved or undone, the page loads again by itself. The old page may show old data until then.
- **A session that may have ended does not take the page away.** See [below](#session).

## The session that ended {#session}

When the session ends, the server answers with another page, such as the one of the sign-in: to a part that updates by itself, to the whole page loaded again, or to a save. With nothing typed, the page changes by itself. With something typed, the page stays, and a notice says that the session may have ended: an answer with another page looks the same for other reasons, so the notice does not affirm it. It has two buttons:

- **"Sign in in another tab"** opens the page that the server answered with, and keeps this one;
- **"Leave this page"** goes there, with no second question.

When the text is undone, the page loads again by itself.

While the notice is there, no part of the page loads again: another person may be signed in by then, and their data would come to this screen. The same is for the requests that the library makes outside the connector, such as the search of an entity field and the form of an editable panel: none goes out, and the answer to one that was on its way is dropped. A screen of yours has it too when it asks with `trackedFetch`, whose promise then rejects with an `AbortError`. **A `fetch` of your own is not covered.**

**Who is signed in is asked before a save.** The person may come back from the other tab and save, but it may also be another person, on the same browser. So, after the notice, the page asks the server for the props `auth` and `csrfToken` before it sends anything, and compares `auth.id` with the one that the page had:

| The server answers | What happens |
|---|---|
| the same `auth.id` | the page takes the new `csrfToken`, the save goes out, and the notice goes away |
| another `auth.id` | nothing is saved, and the notice says that another person signed in. Nothing about them is shown |
| `auth: null`, where somebody was signed in | nothing is saved, and the notice says that the session ended |
| another page, again | nothing is saved, and the notice stays |
| an error, nothing in 15 seconds, or no `auth` | nobody can tell, so nothing is saved, and the notice only offers to copy the text |

It holds for the forms of the library, for `unsaved.save` and for what is sent by `router.post`, `put`, `patch` and `delete`. What it asks of your server, whatever it is:

- **`auth.id`**, in the shared props, says who is signed in: a text that is always the same for one person. `auth: null` says that nobody is. A site that never sends `auth` still keeps the text, and the notice only offers to copy it. If the package of your host does not share `auth`, share it yourself: [the shape is here](custom.md).
- **`csrfToken`**, if your server checks one, is the token of the session of now. Read it from the page when the request goes out, and not from a value that was kept when the form was drawn.
- **Both come when they are asked for alone**, as the only props of a partial load.

Between the answer and the save there is still an instant in which the person may change. Only the server can close it, by refusing a token of another session.

A form of your own that shows it is busy gives a second function to `save`, called when nothing was sent:

```tsx
unsaved.save(save, () => setBusy(false));
```

The data of the page stays on the screen after the session ended. For a shared computer, give it a limit in the entry file. After that time with the notice, the page leaves by itself, and what was typed is lost. It is off by default:

```tsx
import { setSessionNotice } from '@middag-io/react';

setSessionNotice({ leaveAfterMinutes: 15 });
```

The notice is a toast: it needs a `<Toaster>` on the page, which the shells of the library have.

::: warning Calls to the `router` of Inertia
A part that your page loads again with the `router` of `@inertiajs/react` also keeps the text. A visit that it starts, as any other, asks before it leaves.
:::

## The answer that is a full load {#full-load}

The answer to a save may be a page that only the browser opens: a payment page, or a page of the site that is not of the app. The server says where, and says apart that it took what was sent:

| Header | Says |
|---|---|
| `X-Inertia-Location` (with status 409) | open this address with a full load |
| `X-Middag-Accepted: 1` | the save that this answers was taken |

With both, the connector calls `onAccepted` and the browser leaves with no question, unless another form of the page has something typed: then the person is asked first, and may stay. Without the second one the text counts as not saved, so the page stays, with [the notice](#session). That is on purpose: a session that ended also answers with an address, the one of the login, and there nothing was saved.

A server of your own sends `X-Middag-Accepted` only when the save is done: never in the answer to a `get`, nor when it refuses the values, the access or the number of requests. If a proxy takes the header away, or CORS does not expose it, the only effect is that notice.

## Asking about something else {#before}

```tsx
import { router } from '@middag-io/react';

useEffect(
    () =>
        router.on('before', ({ partial, again }) => {
            if (partial || !running) return;
            askThePerson().then((agreed) => agreed && again());
            return false;
        }),
    [running],
);
```

A listener that returns `false` stops the visit, which calls `onCancel` and `onFinish`. `again()` starts the same visit, and the listeners are asked again: say yes the second time. It is asked for a link, for `router.visit()` and for the back and forward buttons, by the Inertia connector and by any other. A prefetch does not ask. `partial` is true when the page stays: a part of it loads again, or all of it by `router.reload()`.

When the back button is refused, the page stays with what was typed. A browser that has the [Navigation API](https://developer.mozilla.org/docs/Web/API/Navigation_API) keeps its history as it was. An older browser cannot say which way the button went, so with Inertia the page that stayed becomes a new entry, and the pages ahead of it are gone:

- after a **back** that was refused, the back button works as before;
- after a **forward** that was refused, the back button opens the page that was ahead, and the page before is one step further.

Closing the tab, or following a link of the host or of another site, is not a visit: use `beforeunload` for them.

## Addresses of another site {#other-sites}

A request of a connector carries what is only for your site. So an address of another one never goes through it, with any connector:

- **a link and a `get`** are opened by the browser, as a common link is. An address that is code, such as `javascript:`, is not opened;
- **a `post`, `put`, `patch` or `delete`** throws an error, and nothing is sent. Send it from the server;
- **a prefetch** does nothing.

`external: true` in an action still says that it opens in another tab.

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

There is one connector for each copy of the library: two apps on the same page that share the copy use the one that was given last. When each has its own connector, give each its own copy.

What the components expect of it:

- **`preserveState`** keeps the page mounted. `router.post`, `put`, `patch` and `delete` ask for it by default, so a refused save never loses what was typed.
- **`onError`** gets the errors by field when the server refuses the values, and **`onFinish`** is always the last call.
- **`reload` with `only`** puts the new props in the page, keeps it mounted, and does not stop another visit. When its answer is another page while a save is on its way, drop it: only the answer to the save says where the person goes, and only it may tell `arrived` or call `onAccepted`.
- **`onAccepted`** is called right before the browser leaves for the page that a save answered with, and only when the server said that it took the save. How it says it is between the connector and its server: see [the answer that is a full load](#full-load).
- **`arrived`** is told when the server took what a visit sent and its answer is another page, before the screen, the address or the history change. It is told for a page that only the browser opens too, when the server said that it took the save. When a listener returns `false`, wait: `go` opens the page, and `stay` ends the visit there, with `onAccepted` and `onFinish`. Do not tell it of a `get`, nor when the values were refused, nor when the page is the one on the screen. A connector that never tells it works as before: the text of the other form is lost with the page.
- **`sentAway`** is told when the server answers with another page what nobody asked to leave by: a `reload`, a `visit` with `only`, or a save that the server did not say it took. Another page is one of the app at another address, one that only the browser opens, or one that is not of the app at all, such as the HTML of a sign-in after a redirect. Tell it before the screen, the address or the history change. When a listener returns `false`, change nothing, and end with `onCancel`, `onFinish` and the outcome `interrupted`. When none does, open the page. Of a reload, do not tell it while a save is on its way. A connector that never tells it loses what was typed when the session ends.
- **`mayShow`** comes in a `reload` with `only`. Call it with the props that came, before the page takes any. When it returns `false`, drop them, and end with `onCancel` and `onFinish`. Without it nothing is saved after the notice of [a session that ended](#session).
- **`signal`** stops the visit when it is aborted, and `onFinish` is called then too. [The polling of a block](blocks.md#polling) needs both.
- **an address of another site** never arrives through the components. Call `visitElsewhere(url, options)` at the start of `visit`, for who calls the connector directly, and refuse an answer that comes from another site, also after a redirect: `fetch` does it with `mode: 'same-origin'`.
- **the history is the work of the connector.** It writes the entry of each page, and listens to `popstate` to open the page of the back and forward buttons. It asks the listeners of `before` there too, with method `get`, and puts the address back when one returns `false`.
- **`before` is told inside the call of `visit()`**, not after a promise or a timer. A form knows its own save by it: told later, the save asks whether to lose the text that it is sending.
- **a visit that a listener of `before` stopped** ends with `onCancel` and `onFinish`, and `again` starts the same one: for the back button, it goes back.
- **the events** are `before`, `arrived`, `sentAway`, `start`, `finish`, `navigate`, `httpException`, `networkError` and `outdated`. The types say what each one carries. `outdated` is only for a connector whose server knows the version of the page: say it before loading the whole page again, and do not when a listener returns `false`.
- **props left for later** (`block.deferred`) are loaded by the connector right after the page. The components wait until they are there.

### A whole one, with the package from npm {#custom-whole}

[`transport.ts` of the `fetch-transport` example](https://github.com/middag-io/middag-react/blob/main/examples/fetch-transport/transport.ts) is a whole connector, about 250 lines over the browser's `fetch` and `history`. Copy that file: it imports from `@middag-io/react` only.

```bash
npm pkg set type=module # vite.config.ts is an ES module
npm install @middag-io/react@rc react react-dom
npm install -D vite @vitejs/plugin-react
```

The entry file, next to it. The other files of the example read the library from the sources of the repository, and are not for your project.

```tsx
// main.tsx
import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import {
    ContractPage,
    I18nProvider,
    registerDefaults,
    TransportErrorReporter,
    TransportProvider,
    usePage,
    type PageContract,
} from '@middag-io/react';
import '@middag-io/react/style.css';

import { createFetchTransport, type Page } from './transport';

registerDefaults();

const first = JSON.parse(document.getElementById('page')!.textContent!) as Page;
const app = createFetchTransport(first);

function Screen() {
    const { props } = usePage<{ contract: PageContract }>();
    return <ContractPage contract={props.contract} />;
}

function App() {
    const { page, id } = useSyncExternalStore(app.subscribe, app.getScreen);
    return (
        <TransportProvider transport={app.transport} page={page}>
            <I18nProvider>
                <TransportErrorReporter>
                    <Screen key={id} />
                </TransportErrorReporter>
            </I18nProvider>
        </TransportProvider>
    );
}

createRoot(document.getElementById('app')!).render(<App />);
app.start();
```

```ts
// vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [react()],
    base: './', // lazy chunks load from beside app.js
    build: { rollupOptions: { input: 'main.tsx', output: { entryFileNames: 'app.js', assetFileNames: '[name][extname]' } } },
});
```

What your server answers to this connector:

- **The first time, a page of HTML** with the element to mount into and the first page beside it, as JSON. In that JSON, write `<` as `\u003c`.

```html
<link rel="stylesheet" href="/dist/main.css">
<div id="app" class="middag-root"></div>
<script id="page" type="application/json">{"url":"/users","props":{"contract":{…}}}</script>
<script type="module" src="/dist/app.js"></script>
```

- **After that, the same `{"url", "props"}` as JSON,** when `Accept` asks for it. `X-Only` names the only props that it wants.
- **A save** comes with `X-CSRF-Token`, the `csrfToken` of the props. Answer it with a redirect to the next page, or with status 422 and `{"errors": {...}}`.
- **A page that is not of your app** is answered with its address in `X-Full-Load`, and with `X-Accepted: 1` when it comes after a save that you took.
