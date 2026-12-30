# Blocks Guide

Extend the UI by creating custom block types that the backend can reference in page contracts.

## Block Architecture

Blocks are React components that receive a typed `BlockProps<TData>` prop. Each block is registered via `registerBlock(type, Component)` so the rendering engine can resolve it at runtime. The backend sends a `BlockDescriptor` with a matching `type` field, and the block receives the full descriptor including `data`, `key`, `title`, `actions`, and `meta`.

```tsx
// blocks/MyWidgetBlock.tsx
import type { BlockProps } from '@middag-io/react';

interface MyWidgetData {
    label: string;
    value: number;
    chart: { x: number; y: number }[];
}

export function MyWidgetBlock({ block }: BlockProps<MyWidgetData>) {
    const { label, value, chart } = block.data;
    return (
        <div className="rounded-lg border p-4">
            <h3>{label}</h3>
            <span className="text-2xl font-bold">{value}</span>
            {/* render chart... */}
        </div>
    );
}
```

## Registration

Register your block once at your app entry point, after calling `registerDefaults()`. The type string must match what the backend sends in the contract.

```tsx
// main.tsx
import { registerBlock } from '@middag-io/react';
import { MyWidgetBlock } from './blocks/MyWidgetBlock';

registerBlock('my_widget', MyWidgetBlock);
```

## Backend Contract {#backend-contract}

The backend includes the block in a page contract by specifying the matching `type` and providing the `data` payload:

```php
$block = [
    'type' => 'my_widget',
    'key' => 'sales-widget',
    'data' => [
        'label' => 'Sales Today',
        'value' => 42,
        'chart' => [...],
    ],
];
```

## Block Props Reference {#block-props-reference}

Every block receives a `block` object with the following properties:

| Prop            | Type                      | Required | Description                                                            |
|-----------------|---------------------------|----------|------------------------------------------------------------------------|
| `block.type`    | `string`                  | Yes      | Block type identifier used to resolve the component from the registry. |
| `block.key`     | `string`                  | Yes      | Unique key for this block instance within the page.                    |
| `block.data`    | `TData`                   | Yes      | Typed data payload specific to this block type.                        |
| `block.title`   | `string`                  | No       | Optional display title rendered by the layout above the block.         |
| `block.subtitle` | `string`                 | No       | Not drawn by the blocks of this package ([what is not drawn](contracts.md#not-drawn)). |
| `block.actions` | `Action[]`                | No       | Action buttons for a block of your own. The blocks of this package read the actions of their `data`. |
| `block.meta`    | `Record<string, unknown>` | No       | Arbitrary metadata for presentation hints (polling, fullBleed, etc.).  |
| `block.variant` | `string`                  | No       | Optional visual variant for the block (e.g. "compact", "card").        |

## Tips

::: tip Keep blocks stateless
Data comes from the contract, not from internal state. If a block needs to change data, send a request to the backend and let it return an updated contract.
:::

::: tip Use block.meta for presentation hints
The `meta` field is ideal for signaling rendering preferences like `fullBleed`, polling intervals, or custom layout options without polluting the typed `data` payload.
:::

::: warning Block type names must be globally unique
Since all blocks share a single registry, prefix your type names with your plugin name to avoid collisions: `myplugin_widget` instead of just `widget`.
:::

## Lazy Loading {#lazy-loading}

Blocks can defer their data until they mount. This is useful for tabbed pages where you don't want to load all tab data upfront.

### How it works

1. The backend sends a block with `data: {}` (empty placeholder) and `meta.lazyProp` pointing to a top-level Inertia prop:

```php
return Inertia::render('Contract:Entitlements/Show', [
    'contract' => $pageContract,  // block has meta.lazyProp = 'invoices'
    'invoices' => Inertia::lazy(fn () => $this->getInvoices($id)),
]);
```

2. When the block mounts, the `LazyBlock` wrapper detects `meta.lazyProp`, reads `usePage().props.invoices`, and if null, calls `router.reload({ only: ['invoices'] })`.

3. The backend returns the data, Inertia merges it into props, and the block re-renders with the loaded data.

### Block descriptor example

```ts
{
  type: 'dense_table',
  key: 'invoices_table',
  data: {},                         // placeholder -- LazyBlock ignores this
  meta: { lazyProp: 'invoices' },   // reads from usePage().props.invoices
}
```

### Works with TabbedPanel

A tab is drawn when it is opened for the first time, so its lazy blocks ask for their data only then. After that it stays: while another tab is open it is hidden, out of the reach of the keyboard and of a screen reader, and what was typed in it is kept. Its tab has a mark while something there is not saved, and leaving the page asks. A block of a hidden tab does not [poll](#polling).

```ts
{
  type: 'tabbed_panel',
  key: 'entity-tabs',
  data: {
    tabs: [
      {
        key: 'overview',
        label: 'Overview',
        blocks: [
          { type: 'detail_panel', key: 'details', data: { sections: [...] } },
        ],
      },
      {
        key: 'invoices',
        label: 'Invoices',
        blocks: [
          { type: 'dense_table', key: 'inv_table', data: {}, meta: { lazyProp: 'invoices' } },
        ],
      },
    ],
  },
}
```

## Polling {#polling}

With `poll` in its descriptor, a block asks the page again at an interval: `intervalMs`, and `stopAfterMs` to end after some time. In a hidden tab one in ten goes out, unless `pauseWhenHidden` is `false`.

There is one request at a time. When the next one is due and the last one still has no answer, the last one is stopped, and the next one may take twice as long, up to one minute. So with a server slower than the interval, the block is updated as often as the server can, and not at each interval. When an answer comes, the time for the next one goes back to what that one needed.

If a block is always slower than its interval, make the interval longer: each request that is stopped is work that the server did for nobody.

## Table State in the URL {#table-state-in-the-url}

A server-mode `dense_table` (any `dense_table` whose `meta.clientSide` is not `true`) keeps its state in the query string under its block key, so it never collides with the host's own parameters (WordPress reads `page` for its admin screen) or with another table on the same page. For a block with `key: 'tickets'`:

| State | Parameter |
|---|---|
| page (1-based) | `tickets[page]` |
| page size | `tickets[per_page]` |
| sort column / direction | `tickets[sort]`, `tickets[direction]` (`asc` or `desc`) |
| search | `tickets[search]` |
| filter, one value | `tickets[filter][<field>]` |
| filter, multiselect | `tickets[filter][<field>][]`, once per value |

- Each change writes the table's whole state. A state without a value (no search, no sort, a cleared filter) is left out of the URL; `page` and `per_page` are always written.
- The table rewrites only the parameters that start with `tickets[`. Every other parameter of the page URL stays as it is. The top-level `page`, `per_page`, `sort`, `direction`, `search` and `filter[...]` are neither read nor written.
- A change of sort, search, filter or page size goes back to page 1.
- Each change of page, page size, sort or filter adds a browser history entry; search writes are debounced, and the writes of one typing burst replace each other. Back and forward restore the table, and the search box re-reads `tickets[search]`.
- Names and values are encoded as `application/x-www-form-urlencoded`.
- A client-side table (`meta.clientSide: true`) writes nothing to the URL but reads `tickets[search]` once on load, so a link such as `?tickets[search]=urgent` opens it filtered.

The server reads the state with `$request->query->all('tickets')`. The key rules (pattern, reserved names, one key per table on a page) are part of the `middag-io/ui` contract.

## Heading Levels {#heading-levels}

The level of each heading is computed from its position on the page, so a page has one `h1` and skips no level, whatever the blocks it is made of:

- The page title is the `h1`. The first headings under it are `h2` (`h3` when the shell renders the title with `titleAs="h2"`).
- What is inside something with a title goes one level deeper: a dashboard card, a section of a form, a markdown card.
- The title of a dialog or of a side panel is an `h2`, and what is inside it starts at `h3`, wherever it was opened from.
- Level 6 is the last one.

The computed level is the default. To choose another one, pass `headingLevel` to the component that has it (`FormPanelBlock`, `FormField`, `FormSection`, `InlineEditablePanel`, `EmptyPlaceholder`, `MarkdownContent`). In `FormPanelBlock` and `FormSection` it is the level of the first headings, and what is inside a section still goes one deeper.

A block or a screen of your own uses the same computation:

```tsx
import { deeperHeadingLevel, HeadingLevelProvider, useHeadingLevel } from "@middag-io/react";

function Panel({ title, children }) {
  const level = useHeadingLevel();
  const Heading = `h${level}`;
  return (
    <section>
      <Heading>{title}</Heading>
      <HeadingLevelProvider level={deeperHeadingLevel(level)}>{children}</HeadingLevelProvider>
    </section>
  );
}
```

## Exported Components {#exported-components}

The standard Community blocks (registered by registerDefaults()) are exported from the barrel for selective registration:

```tsx
import { DenseTableBlock, MetricCardBlock, EmptyStateBlock } from '@middag-io/react';
```

Heavy blocks (condition_tree, sentence_builder, flow_editor, form_builder, chart_panel, kanban_board) ship in `@middag-io/react-pro` and are imported from it; the blocks of this package are on the barrel:

```tsx
import { FlowEditorBlock } from '@middag-io/react-pro';
import { DenseTableBlock } from '@middag-io/react';
```

## ReUI Primitives {#reui-primitives}

Consumers building custom components can import ReUI primitives:

```tsx
import { Button } from '@middag-io/react/reui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@middag-io/react/reui/tabs';
```

See [Block Catalog](/reference/blocks) for the built-in block types with data shape examples.
