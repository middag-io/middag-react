# Page Contracts

A PageContract is a JSON object that fully describes a page. The backend builds it; this library renders it.

::: tip Single source of truth
The wire contract (the shape of `PageContract`, its blocks, actions, fields, shared props and the versioning rules) is specified once, in the [wire contract reference](https://docs.middag.dev/framework/reference/ui/wire-contract). This page covers only what is specific to the React client.
:::

## Where the types come from {#types}

The TypeScript types and Zod schemas are generated from the published JSON Schemas, so they match the wire reference by construction:

- `PageContract`, `PageMeta`, `LayoutDescriptor` and `BlockDescriptor` are exported from `@middag-io/react`. They are the generated wire types with `data` made generic (`BlockDescriptor<TData>`) and actions narrowed to the client's `PageAction`.
- `SharedProps` (with `theme`, `auth`, `navigation`, `flash`) is exported from `@middag-io/react` as well.
- The generated files are not edited by hand; they are refreshed from the schemas.

The contract is read-only once it reaches the client. Every change happens on the backend, which sends a new contract through a visit or a partial reload.

## Rendering flow {#rendering}

```
1. Inertia          page props arrive, with the contract under `contract`
2. ContractPage     validates the contract shape
3. Shell registry   contract.shell   -> shell component
4. Layout registry  layout.template  -> layout component
5. Block registry   each BlockDescriptor in each region -> block component
6. React            Shell > Layout > Blocks
```

`registerDefaults()` fills the registries with the Community shells, layouts, blocks, form fields and table cells. `@middag-io/react-pro`'s `registerProDefaults()`, called after it, adds the Pro blocks and replaces the `product` shell. A host can register its own shells, layouts or blocks with `registerShell()`, `registerLayout()` and `registerBlock()`. An unknown block type renders a placeholder instead of breaking the page.

## Shells in the Community client {#shells}

| `contract.shell`             | Component        | Chrome                                                                                                                      |
| ---------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `product` (default), `basic` | `BasicShell`     | Sidebar with the `navigation` shared prop, header with breadcrumbs, title, page actions and account menu, light/dark toggle |
| `immersive`                  | `ImmersiveShell` | Slim top bar with a close button and the title                                                                              |
| `auth`                       | `AuthShell`      | Centered card for sign-in pages                                                                                             |

Both `BasicShell` and `ImmersiveShell`:

- render the page title as the level-1 heading (`BasicShell` takes `titleAs` for hosts whose page already has an `h1`);
- render a skip link to `#middag-main-content`, the main region; pass `skipLink={false}` when the host renders its own;
- open in the appearance the server declares in `SharedProps.theme.appearance` (`system`, `light` or `dark`), ahead of host detection and an older stored choice. A toggle made by the user afterwards wins and is stored.

The shells add no padding to their content area: layouts and blocks control all spacing (see the [padding model](/reference/layouts#padding-model)).

## See also

- [Block Catalog](/reference/blocks): the blocks this library renders and their props.
- [Layout Templates](/reference/layouts): regions and the padding model.
- [API Reference](/reference/api): every exported type and function.

## What the Community client does not draw {#not-drawn}

These keys are in the contract, so a page with one of them is valid, but the blocks and shells of this package draw nothing for them. A component of your own may read them.

| Key | What to do |
|---|---|
| `subtitle` of a block | No block has a place for it. Put the text in `title`, or in a block of its own. |
| `icon` of a `rich_status` cell | The state is drawn with its words and its color. Say it in `label`. |
| `actions` and `variant` of a block | Each block reads the actions and the variant of its own `data`. |
| `steps` and `multiStep` of a form | The form is drawn whole, in one page. |
| `help` and `inspector` of a page | Only the Pro client has them. |

## What a link opens {#links}

An address that came from the server opens only when the page allows it: one of the site itself, one that starts with `https:`, and what `PageContract.allowedLinks` declares (`schemes` for `mailto` and `tel`, `origins` for a site with `http:`, with its port). No other scheme opens, even when the page declares it. Any other is drawn as its text, and a button with one does nothing. It is the same for the blocks, the shells, the notifications, and the links and images inside HTML and Markdown. The "load more" of a timeline asks only this site, and is not drawn for another address.

In a rich-text field, a new link follows the same rule. One that the saved text already had stays while the field is edited, so that a save does not take it out.

A component of your own asks the same:

```tsx
import { PageLink, usePageLinks } from '@middag-io/react';

<PageLink href={row.href}>{row.name}</PageLink>;

const links = usePageLinks();
links.placeOf(row.href); // 'here', 'elsewhere', or null when it does not open
links.open(row.href);
```
