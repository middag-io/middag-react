# A connector that is not Inertia

`@middag-io/react` draws the page contract and asks a _transport_ to open pages,
send forms and load parts again. This example gives it one of about 200 lines,
over the browser's `fetch` and `history`, with no Inertia and no React in it.

```bash
npm run example:fetch   # from the root of the repository
```

| File           | What it is                                                             |
| -------------- | ---------------------------------------------------------------------- |
| `transport.ts` | the connector: an object with the shape of `Transport`                 |
| `main.tsx`     | the entry file: `<TransportProvider>` gives the connector and the page |
| `server.ts`    | the pages, a table and a form, in the memory of Vite                   |

`tests/browser/` opens this example in CI, and runs the same questions over this
connector and over `@middag-io/react-inertia`.
