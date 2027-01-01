# API Reference

Complete reference for all public exports from `@middag-io/react`.

::: info Import path
All exports are available from the package root: `import { ... } from '@middag-io/react'`. Types are exported with the `type` keyword.
:::

## Components {#components}

### ContractPage

Main page renderer. Resolves shell, layout, and blocks from registries based on the PageContract. This is the only component most consumers need.

```tsx
<ContractPage contract={contract} overlay? help? inspector? />
```

| Prop        | Type            | Required | Default | Description                                                               |
| ----------- | --------------- | -------- | ------- | ------------------------------------------------------------------------- |
| `contract`  | `PageContract`  | Yes      |         | The page contract describing shell, layout, and blocks to render.         |
| `overlay`   | `boolean`       | No       | `false` | When true, renders the page in a full-screen overlay with a close button. |
| `help`      | `HelpData`      | No       |         | Contextual help content shown in the ContextAside panel.                  |
| `inspector` | `InspectorData` | No       |         | Inspector side-panel configuration (endpoint URL and width).              |

## Registration Functions {#registration}

Functions for populating the shell, layout, and block registries. Call `registerDefaults()` once at app startup to register all built-in components.

### registerDefaults()

```ts
function registerDefaults(): void;
```

Registers all built-in shells, layouts, and block types. Idempotent — safe to call multiple times.

::: warning IIFE consumers
WordPress and other IIFE consumers should NOT call `registerDefaults()`. It pulls in every standard block, and their heavy dependencies (@dnd-kit, react-hook-form, zod). With `inlineDynamicImports: true`, these end up in the bundle even if unused. Use [selective registration](#selective-registration) instead.
:::

### registerShell(key, component)

```ts
function registerShell(key: Shell, component: ComponentType<ShellProps>): void;
```

Register a custom shell component for a given shell key. Overrides the default if the key already exists.

| Argument    | Type                                 | Description                                                                       |
| ----------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| `key`       | `'product' \| 'immersive' \| string` | Shell identifier matching the contract shell field. Extensible via `string & {}`. |
| `component` | `ComponentType<ShellProps>`          | React component that receives `{ children }` and renders the shell chrome.        |

### registerLayout(key, component)

```ts
function registerLayout(key: string, component: ComponentType<LayoutProps>): void;
```

Register a custom layout component for a given template key.

| Argument    | Type                         | Description                                                 |
| ----------- | ---------------------------- | ----------------------------------------------------------- |
| `key`       | `string`                     | Layout template key (e.g. 'stack', 'sidebar', 'dashboard'). |
| `component` | `ComponentType<LayoutProps>` | React component receiving `{ layout, renderBlock }`.        |

### registerBlock(key, component)

```ts
function registerBlock<TData>(key: string, component: ComponentType<BlockProps<TData>>): void;
```

Register a custom block component for a given block type key.

| Argument    | Type                               | Description                                            |
| ----------- | ---------------------------------- | ------------------------------------------------------ |
| `key`       | `string`                           | Block type key (e.g. 'dense_table', 'metric_card').    |
| `component` | `ComponentType<BlockProps<TData>>` | React component receiving `{ block }` with typed data. |

The layouts draw the `title` and the `subtitle` of a block above it. A component that draws them itself says so, or they show twice:

```tsx
function ReportBlock({ block }: BlockProps<ReportData>) {
  // draws block.title and block.subtitle in its own card
}
ReportBlock.drawsTitle = true;
```

`markdown_panel`, `empty_state` and `metric_card` are such components.

### Selective registration {#selective-registration}

For IIFE consumers, import and register only the components you need:

```tsx
import {
  DashboardLayout,
  DenseTableBlock,
  EmptyStateBlock,
  MetricCardBlock,
  ProductShell,
  registerBlock,
  registerLayout,
  registerShell,
  SidebarLayout,
  StackLayout,
} from "@middag-io/react";

registerShell("product", ProductShell);
registerLayout("stack", StackLayout);
registerLayout("sidebar", SidebarLayout);
registerLayout("dashboard", DashboardLayout);
registerBlock("dense_table", DenseTableBlock);
registerBlock("metric_card", MetricCardBlock);
registerBlock("empty_state", EmptyStateBlock);
```

Standard blocks, shells, and layouts are exported from the barrel. The `FormPanelBlock` of the barrel is the lazy one: the form code loads when a page renders a `form_panel`.

### Package Export Paths {#export-paths}

| Import path                     | Content                                                                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `@middag-io/react`              | Barrel: types, ContractPage, registries, shells, layouts, the standard Community blocks, providers, MIDDAGThemeProvider, HostSlot |
| `@middag-io/react/style.css`    | CSS bundle (tokens + theme bridge + Tailwind utilities)                                                                           |
| `@middag-io/react/theme.css`    | Source CSS for consumers with their own Tailwind setup                                                                            |
| `@middag-io/react/themes/*.css` | Per-theme CSS (classic, middag)                                                                                                   |
| `@middag-io/react/reui/*`       | ReUI primitives (pre-built ESM + `.d.ts`; extensionless specifiers, e.g. `reui/button`)                                           |
| `@middag-io/react/schemas/*`    | Public JSON Schemas (wire contracts + discovery, from `docs/public/schemas/`), e.g. `schemas/page-contract.json`                  |

#### Wire schemas: two copies, one source {#wire-schema-copies}

The wire schemas (`page-contract.json`, `fragment.json`, `shared-props.json`,
`page-props.json`) are mirrored from a `middag-io/ui` release into
`packages/contracts/schema/`. Each one carries a versioned `$id`, such as
`https://ui-docs.middag.io/schemas/ui/2/page-contract.json`, and
`docs/public/schemas/` holds two copies of it:

- `docs/public/schemas/<file>.json` is the package import point
  (`@middag-io/react/schemas/page-contract.json`) and what the MCP server bundles.
- `docs/public/schemas/ui/2/<file>.json` sits at the path of the `$id`, so the
  `$id` URL resolves on the docs site. The folder comes from the `$id` itself,
  so a contract major moves it without a code change.

`npm run gen:contracts` writes both copies from the same source, and
`npm run gen:contracts:check` (the CI drift gate) fails when either copy is
missing or stale, or when the `ui/2/` folder holds a file no schema maps to.
`manifest.json` and `ai-contract-manifest.json` point to the `ui/2/` URLs.

## Shell Components {#shells}

Built-in shells available for selective registration:

| Export           | Shell key   | Description                                                                                                                    |
| ---------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `ProductShell`   | `product`   | Full shell with offcanvas sidebar, page header, breadcrumbs, floating controls, host header detection, optional admin tab bar. |
| `ImmersiveShell` | `immersive` | Full-screen, no sidebar. Slim top bar with close button. Designed for wizards, flow editors, onboarding.                       |

The `ProductShell` provides:

- Offcanvas collapsible sidebar with navigation
- SidebarFooter with collapse button + AppearanceToggle
- Floating expand + dark mode controls when sidebar is hidden
- Host header height detection (Moodle navbar, WP admin bar)
- Optional admin tab bar (rendered when `admin_tabs` shared prop is present)
- Zero padding on the `<main>` content area (layouts control all spacing)

### Editable panel {#editable-panel}

`BasicShell` (shell keys `basic` and `product`) mounts the editable panel and its provider on every page, and the drawer renders once an action opens it. The page props may carry `editablePanel` (`endpoint`, `submitEndpoint`, `submitMethod`, `width`) as the page-level source; an action may carry its own URLs instead. A custom shell mounts the same pieces with the exported `EditablePanelProvider` and `InlineEditablePanel`.

**Which record the panel opens.** An action whose target kind is `panel` opens, in this order:

1. `target.entity` — `{ type, id }`, the record the server put on the action. It wins on every surface.
2. the identity of the surface that drew the action: the row key of a `dense_table` row (`meta.rowKey`, `id` when absent) or the `id` of a `card_grid` card.
3. otherwise none.

A page action, an `action_grid` item and a `detail_panel` section action have no identity of their own, so they open the record the target names, or none. A row action that is about its own row leaves `entity` out.

**A panel with no record is a fixed resource** — the form that creates a record, or a screen that is not about a record at all. Its `endpoint` and `submitEndpoint` must carry no `{id}`: the client refuses to open or to save otherwise, and logs a development diagnostic naming the URL rather than sending a literal `{id}`. With a record, `{id}` is replaced by the id, percent-encoded as a path segment.

**Where the URLs come from.** The source of one opening is all or nothing. When the `panel` target carries `endpoint`, that opening takes `endpoint`, `submitEndpoint` and `submitMethod` from the target, and the page `editablePanel` gives only its `width`; the target's `size`, when present, still prevails over that width. Without `endpoint` on the target, the page `editablePanel` is the source. With neither, nothing opens and a development diagnostic says that the action carries no `endpoint` and the page ships no config. On a row or card surface, `{field}` in the target's URLs is filled from the row, as it is for `link` and `request` targets there; `{id}` is left for the panel.

**What the save sends.** The panel submits through the Inertia router with the field values as data, so the request body is `application/json` — the panel never sets `forceFormData`, which the `form_panel` block sets only when a field carries a file. A host endpoint has to read the request payload, not the form bag: in PHP `$request->getPayload()->all()`, not `$request->request`, which the framework fills only for a form-encoded body.

Getting that wrong does not look like an error. The endpoint receives an empty bag, so a required value reads as missing — the server either rejects a value the user did in fact choose, or finds nothing to change and answers `2xx`. One real case answered `303` to every save: the author edited, the panel reported success, and the change was gone on reload. **A `2xx` from a panel save is not evidence that anything was written**; check the stored record. With UI-006 this matters on more endpoints than before, because each `panel` action may carry its own `submitEndpoint` instead of sharing the page's.

**Diagnostics.** Every refusal says so in development: a `panel` target on a surface with no panel mounted, an opening or a save whose URL still needs an id, and a `panel` target on a `dense_table` bulk action or `saveViewAction` — a bulk action is about the selection and saving a view is about neither, so both are refused instead of sending a request to an empty URL. A `modal` target on those two opens its dialog.

## Lazy Block Loading {#lazy-blocks}

### LazyBlock

Wrapper that auto-fetches block data with a partial reload when the block mounts.

```tsx
import { isLazyBlock, LazyBlock } from "@middag-io/react";
```

| Export        | Type                                  | Description                                                                   |
| ------------- | ------------------------------------- | ----------------------------------------------------------------------------- |
| `LazyBlock`   | `React.FC<LazyBlockProps>`            | Renders a loading skeleton, triggers `router.reload`, then renders the block. |
| `isLazyBlock` | `(block: BlockDescriptor) => boolean` | Returns true if `block.meta.lazyProp` is a string.                            |

Lazy loading works automatically with ContractPage and TabbedPanelBlock. Set `meta.lazyProp` on a block descriptor and send a corresponding null page prop from the backend. See [Blocks Guide](/guides/blocks#lazy-loading) for details.

## Registries {#registries}

Six registries are `Map` instances that store the mapping from contract keys to React components. Populated by `registerDefaults()` or individual `register*` calls.

| Registry         | Type                                      | Built-in entries                                                    |
| ---------------- | ----------------------------------------- | ------------------------------------------------------------------- |
| `shellRegistry`  | `Map<Shell, ComponentType<ShellProps>>`   | product, immersive                                                  |
| `layoutRegistry` | `Map<string, ComponentType<LayoutProps>>` | stack, sidebar, dashboard, wizard                                   |
| `blockRegistry`  | `Map<string, ComponentType<BlockProps>>`  | All built-in block types (see [Block Reference](/reference/blocks)) |

### Field Registry {#field-registry}

Maps form field component type strings to React field input components. Used internally by FormPanelBlock to resolve the correct input for each `FormFieldNode.component` value.

```tsx
import { registerFieldComponent, resolveFieldComponent } from "@middag-io/react";
import type { FieldComponentProps } from "@middag-io/react";
```

| Export                   | Type                                                                    | Description                              |
| ------------------------ | ----------------------------------------------------------------------- | ---------------------------------------- |
| `registerFieldComponent` | `(type: string, component: ComponentType<FieldComponentProps>) => void` | Register a custom field input component. |
| `resolveFieldComponent`  | `(type: string) => ComponentType<FieldComponentProps> \| undefined`     | Look up a field component by type key.   |

### Icon Registry {#icon-registry}

Maps icon names (kebab-case) and navigation entity types to SVG icon elements. Used by navigation, blocks, actions, and anywhere icons are resolved by name.

```tsx
import { registerEntityIcon, registerIcon, resolveEntityIcon, resolveIcon } from "@middag-io/react";
```

| Export               | Type                                                  | Description                                                  |
| -------------------- | ----------------------------------------------------- | ------------------------------------------------------------ |
| `registerIcon`       | `(name: string, icon: IconSvgElement) => void`        | Register an icon by kebab-case name (e.g. "graduation-cap"). |
| `resolveIcon`        | `(name: string) => IconSvgElement \| undefined`       | Look up an icon by name.                                     |
| `registerEntityIcon` | `(entityType: string, icon: IconSvgElement) => void`  | Register an icon for a navigation entity type.               |
| `resolveEntityIcon`  | `(entityType: string) => IconSvgElement \| undefined` | Look up an entity type icon.                                 |

Built-in: 66 named icons + 11 entity type icons registered by `registerDefaultIcons()`.

### Cell Registry {#cell-registry}

Maps DataTable column variant strings to custom cell renderer components. Extends DenseTable with new column visualizations.

```tsx
import { registerCellRenderer, resolveCellRenderer } from "@middag-io/react";
import type { CellRendererProps } from "@middag-io/react";
```

| Export                 | Type                                                                  | Description                             |
| ---------------------- | --------------------------------------------------------------------- | --------------------------------------- |
| `registerCellRenderer` | `(type: string, component: ComponentType<CellRendererProps>) => void` | Register a custom cell renderer.        |
| `resolveCellRenderer`  | `(type: string) => ComponentType<CellRendererProps> \| undefined`     | Look up a cell renderer by variant key. |

Built-in variants: text, status, badge, boolean, timestamp, link, rich_status, html, link_group, link_status, annotated.

## Providers {#providers}

### I18nProvider

```tsx
<I18nProvider asyncResolver?={resolver}>{children}</I18nProvider>
```

Translation provider. Reads pre-loaded strings from the page props (`theme.strings`) and follows the page `locale`. Optionally accepts an async resolver, which `useHostString` asks for the host strings the server did not pre-load.

Lookup of the library's strings: server strings > bundled strings (`en`, `pt-BR`) > key itself.

| Prop            | Type                     | Required | Description                                                                                                                         |
| --------------- | ------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `children`      | `ReactNode`              | Yes      | Child components that can access translation functions.                                                                             |
| `asyncResolver` | `HostStringResolver`     | No       | Optional async function that `useHostString` asks for a host string not in the pre-loaded ones.                                     |

See [Providers Guide](/guides/providers) and [i18n Guide](/guides/i18n) for details.

### useTranslation()

```ts
function useTranslation(): { t; tAsync };
```

| Return   | Type                                                   | Description                                                                |
| -------- | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| `t`      | `(key: string) => string`                              | Synchronous lookup. Returns the key itself if not yet loaded.              |
| `tAsync` | `(key: string, component?: string) => Promise<string>` | Async lookup using the injected resolver. Falls back to returning the key. |

## Theme Functions {#theme}

Appearance management with a server declaration, host detection and manual override. Resolution order: a server-declared appearance (`SharedProps.theme.appearance`) the user has not toggled since > manual choice > host (Moodle/WP) > OS. A toggle made under the same declaration wins on later loads; a different declaration wins again.

| Function                   | Signature                                 | Description                                                                                                                                                         |
| -------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getStoredAppearance`      | `() => Appearance`                        | Read stored preference from localStorage. Returns 'system' if none.                                                                                                 |
| `setAppearance`            | `(pref: Appearance) => void`              | Persist preference, resolve effective theme, apply to DOM.                                                                                                          |
| `cycleAppearance`          | `() => Appearance`                        | Cycle: system > light > dark > system. Persists and applies.                                                                                                        |
| `getEffectiveTheme`        | `(pref: Appearance) => 'light' \| 'dark'` | Resolve 'system' to concrete theme via host detection + OS.                                                                                                         |
| `applyTheme`               | `(theme: EffectiveTheme) => void`         | Apply resolved theme to DOM (data-theme on the .middag-root elements of the plugin's scope, class on html).                                                                                            |
| `toggleDir`                | `() => 'ltr' \| 'rtl'`                    | Toggle document direction. Persists in localStorage.                                                                                                                |
| `initDir`                  | `() => void`                              | Restore persisted direction on page load.                                                                                                                           |
| `onSystemThemeChange`      | `(cb?: () => void) => () => void`         | Listen for OS theme changes. Only reacts when preference is 'system'. Returns cleanup function.                                                                     |
| `resolveInitialAppearance` | `(declared: unknown) => Appearance`       | Resolve the opening appearance from the server declaration and the stored choice. Stores a new declaration. Unknown values fall back to the stored choice.          |
| `initDeclaredAppearance`   | `(declared: unknown) => void`             | Resolve as above and apply to the DOM. Does nothing without a known declaration.                                                                                    |
| `useDeclaredAppearance`    | `(declared: unknown) => void`             | Hook for custom shells: runs `initDeclaredAppearance` in a layout effect, once per declared value. The built-in shells call it with `SharedProps.theme.appearance`. |

See [Theme Guide](/guides/theme) for usage examples.

## Hooks {#hooks}

### useIsDark()

```ts
function useIsDark(): boolean;
```

Returns true when the effective theme is 'dark'. Reacts to theme changes via the `data-theme` attribute on `.middag-root` elements.

```tsx
import { useIsDark } from "@middag-io/react";

function Logo() {
  const isDark = useIsDark();
  return <img src={isDark ? "/logo-white.svg" : "/logo-dark.svg"} alt="Logo" />;
}
```

## getPortalContainer {#get-portal-container}

```ts
function getPortalContainer(scope?: string): HTMLElement | undefined;
function registerMountElement(el: Element): void;
```

The element every portal of the library mounts into: one container per plugin
scope, `#middag-portals-<scope>`, which carries `.middag-root`,
`data-middag-portals`, `data-middag-scope` and the theme of the root of the same
scope, so the scoped styles reach it (`#middag-portals` on an unscoped page).
The scope defaults to the mount element's `data-middag-scope`: the host calls
`registerMountElement(el)` once with the element it passes to `createRoot`.

**The library creates it.** A host does not need to mount a container, and one
that already does keeps working — the existing node is reused. Returns
`undefined` when there is no document (server render), which every portal
vendor reads as "not yet".

Use it when you portal your own content into a Moodle page:

```tsx
import { getPortalContainer } from "@middag-io/react";

createPortal(<MyOverlay />, getPortalContainer());
```

Anything portalled to `document.body` instead lands outside the isolation
boundary: the host's unlayered CSS applies and the library's scoped utilities
do not, which renders as a surface with no background, no width and no
stacking.

## Types: Page Contract {#types-page-contract}

Core types for the contract-driven page system. The backend sends `PageContract` via Inertia props.

```ts
interface PageContract {
  version: "2";
  shell: "product" | "immersive" | (string & {});
  page: PageMeta;
  layout: LayoutDescriptor;
  entities?: Record<string, string>;
}

interface PageMeta {
  key: string;
  title: string;
  subtitle?: string;
  icon?: string;
  badge?: PageBadge;
  favoritable?: boolean;
  breadcrumbs?: Breadcrumb[];
  actions?: Action[];
  filterTabs?: PageFilterTab[];
  activeFilterTab?: string;
}

interface BlockDescriptor<TData = Record<string, unknown>> {
  type: string; // block type key (e.g. 'dense_table')
  key: string; // unique key within the page
  data: TData; // typed data payload (empty {} for lazy blocks)
  variant?: string;
  title?: string;
  subtitle?: string;
  actions?: Action[];
  meta?: Record<string, unknown>;
  // Reserved meta keys:
  //   fullBleed: boolean -- skip horizontal padding (edge-to-edge)
  //   lazyProp: string   -- Inertia prop key for lazy-loaded data
  //   loading: boolean   -- show loading skeleton
}

interface LayoutDescriptor {
  template: "stack" | "sidebar" | "dashboard" | "wizard" | (string & {});
  regions: Record<string, BlockDescriptor[]>;
  meta?: Record<string, unknown>;
}

interface HelpData {
  title: string;
  description: string;
  sections?: HelpSection[];
  tips?: HelpTip[];
  shortcuts?: HelpShortcut[];
  learnMore?: string;
}

interface ContractPageProps {
  contract: PageContract;
  overlay?: boolean;
  help?: HelpData;
  inspector?: InspectorData;
}
```

## Types: SharedProps {#types-shared-props}

Typed Inertia shared props sent on every request, generated from the middag-php-ui `SharedProps` value object. They are the only carrier of session data (user, capabilities, theme, locale); the page contract carries none.

```ts
interface SharedProps {
  auth?: SharedAuth;
  theme?: SharedTheme;
  flash?: FlashMessages;
  errors?: FormErrors | FormErrorBags; // a flat map, or one map per Inertia error bag
  csrfToken?: string;
  locale?: string; // e.g. 'pt-BR', 'en'
  scope?: Record<string, unknown>;
  navigation?: NavigationTree;
  [key: string]: unknown;
}

interface SharedAuth {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string;
  roles?: string[];
  capabilities: string[];
  logoutUrl?: string;
}

interface SharedTheme {
  appearance?: "system" | "light" | "dark";
  strings?: Record<string, string>;
}

interface FlashMessages {
  success?: string;
  error?: string;
  info?: string;
  warning?: string;
}
```

## Types: Navigation {#types-navigation}

Navigation contract types. The unified tree model is the single supported shape.

```ts
interface NavigationTree {
  tree: NavigationNode[];
  activeKey: string;
  footer: NavigationNode[];
}

interface NavigationNode {
  key: string;
  label: Label;
  icon?: string;
  href?: string;
  badge?: string;
  entityType?: string; // resolved through registerEntityIcon()
  badgeEmphasis?: string; // Emphasis: 'subtle' | 'strong'
  tone?: string; // Tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger'
  target?: string;
  active?: true;
  drilldown?: true;
  collapsible?: true;
  defaultOpen?: true;
  children?: NavigationNode[];
}
```

See [Navigation Guide](/guides/navigation) for usage details.

## Types: Registry {#types-registry}

Props interfaces for registered components.

```ts
// Shell component receives children to render inside the chrome
type ShellProps = { children: ReactNode };

// Layout component receives the layout descriptor and a render function
type LayoutProps = {
  layout: LayoutDescriptor;
  renderBlock: (block: BlockDescriptor) => ReactElement | null;
};

// Block component receives the full block descriptor with typed data
type BlockProps<TData = Record<string, unknown>> = {
  block: BlockDescriptor<TData>;
};
```

## Types: Block Data {#types-block-data}

Data contracts for the registered block types. Each block component receives a `BlockDescriptor<TData>` where TData is one of these interfaces.

| Type Key            | Data Interface            | Description                                                                            |
| ------------------- | ------------------------- | -------------------------------------------------------------------------------------- |
| `dense_table`       | DenseTableBlockData       | Full-featured table with sort, filter, pagination, bulk/row actions, density toggle.   |
| `metric_card`       | MetricCardBlockData       | KPI card with value, delta, icon, optional link.                                       |
| `status_strip`      | StatusStripBlockData      | Horizontal health indicators with score dots and key/value pairs.                      |
| `detail_panel`      | DetailPanelBlockData      | Sections of label/value fields (text, status, timestamp, link, code, email).           |
| `activity_timeline` | ActivityTimelineBlockData | Grouped timeline entries with actor, action, icon, color, timestamp.                   |
| `card_grid`         | CardGridBlockData         | Card-based grid. Variants: default, store, connector.                                  |
| `markdown_panel`    | MarkdownPanelBlockData    | Sanitized markdown rendering with syntax highlight and copy button.                    |
| `link_list`         | LinkListBlockData         | Vertical list of links with icon, label, description.                                  |
| `tabbed_panel`      | TabbedPanelBlockData      | Tab container that nests other blocks. Each tab has key, label, and blocks array.      |
| `empty_state`       | EmptyStateBlockData       | Empty/error/first-use placeholder. Variants: first_use, no_results, error, permission. |
| `form_panel`        | FormPanelBlockData        | Schema-driven form with sections, groups, conditional fields, dirty tracking.          |
| `action_grid`       | ActionGridBlockData       | Grid of action cards with icon, title, description, execute button.                    |
| `condition_tree`    | ConditionTreeBlockData    | AND/OR tree for condition rules with nesting.                                          |
| `sentence_builder`  | SentenceBuilderBlockData  | Natural language rule builder for audience segments.                                   |
| `flow_editor`       | FlowEditorBlockData       | Canvas with draggable nodes and edges for workflow editing.                            |
| `form_builder`      | FormBuilderBlockData      | Drag-and-drop form field builder.                                                      |
| `workflow_progress` | WorkflowProgressBlockData | Horizontal stepper showing linear workflow states (past/current/future).               |
| `chart_panel`       | ChartPanelBlockData       | Multi-series chart (bar, line, area, pie) via Recharts. Lazy-loaded.                   |
| `kanban_board`      | KanbanBoardBlockData      | Drag-and-drop kanban board with columns and cards. Lazy-loaded.                        |

See [Block Catalog](/reference/blocks) for data shape examples.

## Types: Theme {#types-theme}

```ts
type Appearance = "system" | "light" | "dark";
type EffectiveTheme = "light" | "dark";
type AsyncStringResolver = (key: string, component?: string) => Promise<string>;
```

## Other Page Types {#other-types}

```ts
type Shell = "product" | "immersive" | (string & {});

type LayoutTemplate = "stack" | "sidebar" | "dashboard" | "wizard" | (string & {});

interface PageFilterTab {
  key: string;
  label: string;
  badge?: number | string;
}

interface Breadcrumb {
  label: string;
  href?: string;
  external?: boolean;
}

interface Action {
  id: string;
  label: Label;
  target: ActionTarget;
  intent: ActionIntent;
  icon?: string;
  confirmation?: ActionConfirmation;
  capability?: string;
  disabled?: true;
  loading?: true;
}

type ActionTarget =
  | { kind: "link"; href: string; external?: true }
  | { kind: "request"; endpoint: string; method: HttpMethod }
  | {
      kind: "panel";
      size?: Size;
      entity?: { type: string; id: string | number };
      endpoint?: string;
      submitEndpoint?: string;
      submitMethod?: "post" | "put" | "patch";
    }
  | { kind: "modal"; blocks: BlockDescriptor[]; title?: Label; size?: Size };

interface InspectorData {
  endpoint: string;
  width: number;
}

interface HelpSection {
  title: string;
  body: string;
}

interface HelpTip {
  icon?: string;
  text: string;
}

interface HelpShortcut {
  keys: string;
  action: string;
}
```

## Types: Inspector response {#types-inspector-response}

The data an inspector provider puts in `InspectorContext` for the selected item. It is not part of the wire schema: the page props only carry the `InspectorData` descriptor (endpoint, width and optional poll), and the provider fetches this response from that endpoint.

```ts
interface InspectorResponse {
  title: string;
  subtitle?: string;
  badge?: string;
  tone?: Tone;            // 'neutral' | 'info' | 'success' | 'warning' | 'danger'; unknown renders as neutral
  badgeEmphasis?: Emphasis; // 'subtle' (default) | 'strong'; unknown renders as subtle
  headerActions?: InspectorHeaderAction[];
  activityCount?: number;
  sections: InspectorSection[];
}
```

| Export                 | Description                                                                                                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `InspectorStatusBadge` | Renders `badge` coloured by `tone` and weighted by `badgeEmphasis`, through the same Tone styling as table and navigation badges. Renders nothing without a `badge`. |
