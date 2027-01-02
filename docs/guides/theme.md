# Theme Guide

The MIDDAG design system is built on CSS custom properties (design tokens) using the OKLCH color space, which provides perceptually uniform color manipulation — equal numeric steps produce equal visual contrast, regardless of hue.

## Token Reference {#token-reference}

The token sheets define every token on `:root`. In a host build, `cssIsolate({ scope })` moves them onto the plugin's root, `.middag-root[data-middag-scope="<scope>"]`, so each plugin on a page keeps its own values (see [Plugin scope](#plugin-scope)). Dark mode values apply through `.dark` (on `<html>` or any ancestor) or `[data-theme="dark"]`.

### Canvas

| Token          | Light Default           | Dark Default               | Purpose            |
| -------------- | ----------------------- | -------------------------- | ------------------ |
| `--background` | `oklch(0.99 0.001 286)` | `oklch(0.13 0.01 285.82)`  | Page background    |
| `--foreground` | `oklch(0.17 0.01 286)`  | `oklch(0.93 0.005 285.82)` | Default text color |

### Primary (Brand)

| Token                  | Light Default              | Dark Default              | Purpose                                       |
| ---------------------- | -------------------------- | ------------------------- | --------------------------------------------- |
| `--primary`            | `oklch(0.21 0.034 264.06)` | `oklch(0.6 0.06 264.06)`  | Brand color for buttons, links, active states |
| `--primary-foreground` | `oklch(0.98 0 0)`          | `oklch(0.1 0.01 264.06)`  | Text on primary surfaces                      |
| `--primary-subtle`     | `oklch(0.95 0.012 264.06)` | `oklch(0.22 0.03 264.06)` | Soft primary background (badges, tags)        |
| `--primary-muted`      | `oklch(0.88 0.02 264.06)`  | `oklch(0.28 0.04 264.06)` | Muted primary (hover states, borders)         |

### Secondary

| Token                    | Light Default           | Dark Default              | Purpose                      |
| ------------------------ | ----------------------- | ------------------------- | ---------------------------- |
| `--secondary`            | `oklch(0.97 0.001 286)` | `oklch(0.2 0.005 286.38)` | Secondary button backgrounds |
| `--secondary-foreground` | `oklch(0.45 0.01 286)`  | `oklch(0.9 0.005 285.82)` | Text on secondary surfaces   |

### Destructive

| Token                      | Light Default            | Dark Default             | Purpose                      |
| -------------------------- | ------------------------ | ------------------------ | ---------------------------- |
| `--destructive`            | `oklch(0.56 0.23 27.33)` | `oklch(0.63 0.24 27.33)` | Error states, delete actions |
| `--destructive-foreground` | `oklch(0.98 0 0)`        | `oklch(0.1 0.01 27.33)`  | Text on destructive surfaces |
| `--destructive-subtle`     | `oklch(0.95 0.05 27.33)` | `oklch(0.22 0.06 27.33)` | Soft error background        |
| `--destructive-muted`      | `oklch(0.88 0.08 27.33)` | `oklch(0.28 0.08 27.33)` | Muted error (hover, borders) |
| `--destructive-text`       | `oklch(0.48 0.2 27.33)`  | `oklch(0.74 0.16 27.33)` | Error-colored text (AA)      |

### Success

| Token                  | Light Default          | Dark Default           | Purpose                        |
| ---------------------- | ---------------------- | ---------------------- | ------------------------------ |
| `--success`            | `oklch(0.52 0.16 155)` | `oklch(0.62 0.17 155)` | Positive states, confirmations |
| `--success-foreground` | `oklch(0.98 0 0)`      | `oklch(0.1 0.01 155)`  | Text on success surfaces       |
| `--success-subtle`     | `oklch(0.95 0.04 155)` | `oklch(0.2 0.04 155)`  | Soft success background        |
| `--success-muted`      | `oklch(0.88 0.06 155)` | `oklch(0.26 0.06 155)` | Muted success (hover, borders) |
| `--success-text`       | `oklch(0.45 0.13 155)` | `oklch(0.76 0.15 155)` | Success-colored text (AA)      |

### Warning

| Token                  | Light Default         | Dark Default          | Purpose                             |
| ---------------------- | --------------------- | --------------------- | ----------------------------------- |
| `--warning`            | `oklch(0.75 0.18 75)` | `oklch(0.78 0.18 75)` | Caution states, non-blocking alerts |
| `--warning-foreground` | `oklch(0.18 0.02 75)` | `oklch(0.15 0.02 75)` | Text on warning surfaces            |
| `--warning-subtle`     | `oklch(0.96 0.04 75)` | `oklch(0.22 0.04 75)` | Soft warning background             |
| `--warning-muted`      | `oklch(0.9 0.06 75)`  | `oklch(0.28 0.06 75)` | Muted warning (hover, borders)      |
| `--warning-text`       | `oklch(0.48 0.11 60)` | `oklch(0.82 0.15 75)` | Warning-colored text (AA)           |

### Info

| Token               | Light Default          | Dark Default           | Purpose                     |
| ------------------- | ---------------------- | ---------------------- | --------------------------- |
| `--info`            | `oklch(0.54 0.16 250)` | `oklch(0.65 0.16 250)` | Informational callouts      |
| `--info-foreground` | `oklch(0.98 0 0)`      | `oklch(0.1 0.01 250)`  | Text on info surfaces       |
| `--info-subtle`     | `oklch(0.95 0.04 250)` | `oklch(0.2 0.04 250)`  | Soft info background        |
| `--info-muted`      | `oklch(0.88 0.06 250)` | `oklch(0.26 0.06 250)` | Muted info (hover, borders) |
| `--info-text`       | `oklch(0.47 0.15 250)` | `oklch(0.76 0.12 250)` | Info-colored text (AA)      |

::: info Status text tokens
`--success`, `--warning`, `--info` and `--destructive` are fill colors. For text in a status color use the matching `--*-text` token (`text-success-text`, `text-warning-text`, `text-info-text`, `text-destructive-text`): it keeps WCAG AA (4.5:1) on the canvas, the card, the `*-subtle` surface and the badge tints, in light and dark mode. `npm run theme:contrast` checks every text pair the components render, in light and dark mode, for the default tokens and every bundled theme; a known failure is listed, with its reason, in `KNOWN_EXCEPTIONS` (`scripts/check-contrast.mjs`).
:::

### Neutral (Surface & Structure)

| Token                 | Light Default              | Dark Default               | Purpose                                          |
| --------------------- | -------------------------- | -------------------------- | ------------------------------------------------ |
| `--muted`             | `oklch(0.97 0.001 286)`    | `oklch(0.2 0.005 286.38)`  | Muted backgrounds (disabled, secondary panels)   |
| `--muted-foreground`  | `oklch(0.51 0.008 286)`    | `oklch(0.62 0.01 285.82)`  | Text on muted surfaces (help text, placeholders) |
| `--accent`            | `oklch(0.97 0.001 286)`    | `oklch(0.22 0.005 286.38)` | Accent backgrounds (hover rows, active nav)      |
| `--accent-foreground` | `oklch(0.21 0.014 285.82)` | `oklch(0.9 0.005 285.82)`  | Text on accent surfaces                          |

### Structure

| Token      | Light Default             | Dark Default               | Purpose              |
| ---------- | ------------------------- | -------------------------- | -------------------- |
| `--border` | `oklch(0.92 0.004 286)`   | `oklch(0.28 0.005 286.32)` | Default border color |
| `--input`  | `oklch(0.64 0.004 286)`   | `oklch(0.5 0.005 286.32)`  | Input field borders  |
| `--ring`   | `oklch(0.64 0.03 256.85)` | `oklch(0.55 0.04 256.85)`  | Focus ring color     |

### Overlays

| Token                  | Light Default               | Dark Default               | Purpose                     |
| ---------------------- | --------------------------- | -------------------------- | --------------------------- |
| `--popover`            | `oklch(1 0 0)`              | `oklch(0.18 0.008 285.82)` | Popover/dropdown background |
| `--popover-foreground` | `oklch(0.145 0.014 285.82)` | `oklch(0.93 0.005 285.82)` | Text inside popovers        |
| `--card`               | `oklch(1 0 0)`              | `oklch(0.17 0.008 285.82)` | Card background             |
| `--card-foreground`    | `oklch(0.145 0.014 285.82)` | `oklch(0.93 0.005 285.82)` | Text inside cards           |

### Invert

| Token                 | Light Default              | Dark Default              | Purpose                             |
| --------------------- | -------------------------- | ------------------------- | ----------------------------------- |
| `--invert`            | `oklch(0.21 0.014 285.82)` | `oklch(0.7 0.01 285.82)`  | Inverted surface (tooltips, toasts) |
| `--invert-foreground` | `oklch(0.985 0 0)`         | `oklch(0.13 0.01 285.82)` | Text on inverted surfaces           |

### Sidebar

| Token                          | Light Default              | Dark Default               | Purpose                         |
| ------------------------------ | -------------------------- | -------------------------- | ------------------------------- |
| `--sidebar`                    | `oklch(0.975 0.002 286)`   | `oklch(0.12 0.008 285.82)` | Sidebar background              |
| `--sidebar-foreground`         | `oklch(0.45 0.01 286)`     | `oklch(0.7 0.01 264.06)`   | Sidebar text color              |
| `--sidebar-primary`            | `oklch(0.21 0.034 264.06)` | `oklch(0.6 0.06 264.06)`   | Sidebar active item color       |
| `--sidebar-primary-foreground` | `oklch(0.98 0 0)`          | `oklch(0.1 0.01 264.06)`   | Text on sidebar active items    |
| `--sidebar-accent`             | `oklch(0.93 0.012 264)`    | `oklch(0.22 0.02 264.06)`  | Sidebar hover/focus background  |
| `--sidebar-accent-foreground`  | `oklch(0.21 0.014 285.82)` | `oklch(0.9 0.005 285.82)`  | Text on sidebar accent surfaces |
| `--sidebar-hover`              | `oklch(0.955 0.003 286)`   | `oklch(0.185 0.006 286)`   | Sidebar item hover background   |
| `--sidebar-border`             | `oklch(0.91 0.005 286)`    | `oklch(0.25 0.005 286.32)` | Sidebar divider/border color    |

### Chart

| Token       | Light Default               | Dark Default               | Purpose                       |
| ----------- | --------------------------- | -------------------------- | ----------------------------- |
| `--chart-1` | `oklch(0.646 0.222 41.116)` | `oklch(0.7 0.2 41.116)`    | Chart series 1 (orange)       |
| `--chart-2` | `oklch(0.6 0.118 184.714)`  | `oklch(0.65 0.12 184.714)` | Chart series 2 (teal)         |
| `--chart-3` | `oklch(0.398 0.07 227.392)` | `oklch(0.5 0.07 227.392)`  | Chart series 3 (steel blue)   |
| `--chart-4` | `oklch(0.828 0.189 84.429)` | `oklch(0.85 0.17 84.429)`  | Chart series 4 (yellow-green) |
| `--chart-5` | `oklch(0.769 0.188 70.08)`  | `oklch(0.8 0.17 70.08)`    | Chart series 5 (amber)        |

### Typography

| Token         | Default                                                        | Purpose               |
| ------------- | -------------------------------------------------------------- | --------------------- |
| `--font-sans` | `"Figtree Variable", "Figtree", ui-sans-serif, system-ui, ...` | Primary UI font stack |
| `--font-mono` | `"JetBrains Mono", "Fira Code", ui-monospace, ...`             | Monospace font stack  |

### Border Radius

| Token           | Default           | Purpose                                         |
| --------------- | ----------------- | ----------------------------------------------- |
| `--radius`      | `0.625rem` (10px) | Base radius used by Tailwind theme calculations |
| `--radius-none` | `0px`             | No rounding                                     |
| `--radius-sm`   | `4px`             | Small elements (checkboxes, chips)              |
| `--radius-md`   | `6px`             | Medium elements (inputs, small cards)           |
| `--radius-lg`   | `8px`             | Large elements (cards, panels)                  |
| `--radius-xl`   | `12px`            | Extra large (modals, dialogs)                   |
| `--radius-2xl`  | `16px`            | Full panels, hero sections                      |
| `--radius-full` | `9999px`          | Pill shape (avatars, badges)                    |

::: info Tailwind radius mapping
`tokens.css` is the only place that sets the `--radius-*` values. The Tailwind `@theme` block (`tailwind-theme.css`, `theme.css`) points `rounded-sm` … `rounded-2xl` at these tokens, so override `--radius-sm` … `--radius-2xl` to change the corners. `--radius` is the base value for the vendored primitives that compute from it (`calc(var(--radius) - 5px)`); overriding it does not rescale the `--radius-*` scale.
:::

### Shadows

| Token          | Light Default                                   | Dark Default                   | Purpose                             |
| -------------- | ----------------------------------------------- | ------------------------------ | ----------------------------------- |
| `--shadow-xs`  | `0 1px 2px oklch(0 0 0 / 0.04)`                 | `0 1px 2px oklch(0 0 0 / 0.2)` | Subtle elevation (buttons)          |
| `--shadow-sm`  | `0 1px 3px ... / 0.06, 0 1px 2px ... / 0.04`    | `... / 0.25, ... / 0.2`        | Low elevation (cards)               |
| `--shadow-md`  | `0 4px 6px ... / 0.06, 0 2px 4px ... / 0.04`    | `... / 0.3, ... / 0.2`         | Medium elevation (dropdowns)        |
| `--shadow-lg`  | `0 10px 15px ... / 0.08, 0 4px 6px ... / 0.04`  | `... / 0.35, ... / 0.2`        | High elevation (popovers)           |
| `--shadow-xl`  | `0 20px 25px ... / 0.08, 0 8px 10px ... / 0.04` | `... / 0.35, ... / 0.2`        | Very high elevation (modals)        |
| `--shadow-2xl` | `0 25px 50px oklch(0 0 0 / 0.12)`               | `... / 0.45`                   | Maximum elevation (command palette) |

Dark mode increases shadow opacity so shadows remain visible on dark surfaces.

### Spacing (8px base grid)

| Token         | Value  | Purpose                      |
| ------------- | ------ | ---------------------------- |
| `--space-0`   | `0px`  | No spacing                   |
| `--space-0.5` | `2px`  | Hairline gap                 |
| `--space-1`   | `4px`  | Tight internal padding       |
| `--space-1.5` | `6px`  | Small internal padding       |
| `--space-2`   | `8px`  | Base unit                    |
| `--space-3`   | `12px` | Comfortable internal padding |
| `--space-4`   | `16px` | Standard padding             |
| `--space-5`   | `20px` | Medium gap                   |
| `--space-6`   | `24px` | Section padding              |
| `--space-8`   | `32px` | Large gap                    |
| `--space-10`  | `40px` | Section margin               |
| `--space-12`  | `48px` | Large section margin         |
| `--space-16`  | `64px` | Page-level spacing           |
| `--space-20`  | `80px` | Maximum spacing              |

### Motion

| Token                 | Value                               | Purpose                           |
| --------------------- | ----------------------------------- | --------------------------------- |
| `--duration-instant`  | `0ms`                               | No animation                      |
| `--duration-fast`     | `100ms`                             | Micro-interactions (hover, focus) |
| `--duration-normal`   | `150ms`                             | Standard transitions              |
| `--duration-moderate` | `200ms`                             | Panel slides, accordion           |
| `--duration-slow`     | `300ms`                             | Page transitions, modals          |
| `--duration-slower`   | `500ms`                             | Complex animations                |
| `--ease-default`      | `cubic-bezier(0.2, 0, 0, 1)`        | General-purpose easing            |
| `--ease-in`           | `cubic-bezier(0.4, 0, 1, 1)`        | Accelerating (exit)               |
| `--ease-out`          | `cubic-bezier(0, 0, 0.2, 1)`        | Decelerating (enter)              |
| `--ease-bounce`       | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Playful overshoot                 |

::: tip Reduced motion
When `prefers-reduced-motion: reduce` is active, all animation and transition durations are forced to `0.01ms`.
:::

### Layout Dimensions

| Token                    | Value    | Purpose                             |
| ------------------------ | -------- | ----------------------------------- |
| `--content-max-width`    | `1296px` | Default content container max-width |
| `--content-narrow`       | `864px`  | Narrow content (forms, articles)    |
| `--content-wide`         | `1440px` | Wide content (dashboards)           |
| `--sidebar-width`        | `260px`  | Sidebar expanded width              |
| `--sidebar-width-mobile` | `300px`  | Sidebar width on mobile (overlay)   |

### Z-Index Scale

Public override point: only `--z-toast` is read by the engine (the page progress bar). The others are kept for hosts to set or read and will not be removed as unused.

| Token          | Value | Purpose                         |
| -------------- | ----- | ------------------------------- |
| `--z-base`     | `0`   | Base layer                      |
| `--z-sticky`   | `10`  | Sticky headers, toolbars        |
| `--z-dropdown` | `20`  | Dropdown menus                  |
| `--z-overlay`  | `30`  | Overlays, backdrops             |
| `--z-popover`  | `40`  | Popovers, tooltips              |
| `--z-modal`    | `50`  | Modal dialogs                   |
| `--z-toast`    | `60`  | Toast notifications             |
| `--z-command`  | `100` | Command palette (always on top) |

### Icon Sizes

The size of an icon itself, not of the box around it (a 32px icon button is a box; its icon is `icon-md`). Use the utility on the icon: `<HugeiconsIcon icon={…} className="icon-sm" />`. `lint:design` flags an icon sized by a number (`size={14}`).

An illustration is not an icon: the large icon of an empty state (32–56px) and of the file drop zone (32px) stays above the scale, with a `design-tokens-ignore` comment.

| Token            | Value  | Utility   | Use                                   |
| ---------------- | ------ | --------- | ------------------------------------- |
| `--icon-size-xs` | `12px` | `icon-xs` | Inside badges, next to small text     |
| `--icon-size-sm` | `14px` | `icon-sm` | Compact menus, tags, small buttons    |
| `--icon-size-md` | `16px` | `icon-md` | Default: buttons, fields, sidebar     |
| `--icon-size-lg` | `20px` | `icon-lg` | Alerts, section titles, large buttons |
| `--icon-size-xl` | `24px` | `icon-xl` | Empty states, highlights, headers     |

---

## Built-in Themes {#built-in-themes}

A theme is two things: a CSS file, with the colors, the radius and the shadows under a class, and a set of **variations**, the choices that a component makes and CSS cannot (the variant of a badge, the density of a table).

This package ships two themes:

| Theme         | Class           | CSS                                   | What it is                                      |
| ------------- | --------------- | ------------------------------------- | ----------------------------------------------- |
| **`classic`** | `theme-classic` | `@middag-io/react/themes/classic.css` | The default. A page with no theme has its look. |
| **`middag`**  | `theme-middag`  | `@middag-io/react/themes/middag.css`  | The MIDDAG brand: its colors, fonts and radius. |

The two have the same variations, so only the colors, the fonts and the radius change between them. Any other theme comes from whoever has its CSS, and is [registered](#register-a-theme).

### Using a theme

1. Import its CSS file **after** `style.css`:

```ts
import "@middag-io/react/style.css";
import "@middag-io/react/themes/middag.css";
```

2. Put its class on `<body>`, so portals like toasts and modals also pick it up:

```ts
document.body.classList.add("theme-middag");
```

The class also works on the `.middag-root` element. In both places `classic` and `middag` show their own colors in light and in dark mode, when the theme file loads **after** `style.css`. In the other order the dark colors are not guaranteed. With no theme class, the page has the default tokens of this guide.

3. Tell the components, so they take the variations of the theme:

```tsx
import { MIDDAGThemeProvider } from "@middag-io/react";

<MIDDAGThemeProvider theme="middag">
  <App />
</MIDDAGThemeProvider>;
```

With no provider, the components look like `classic`.

### Registering a theme {#register-a-theme}

Register a theme once, where the app starts:

```ts
import { registerTheme } from "@middag-io/react";

import "./ocean.css"; // the tokens, under .theme-ocean

registerTheme({
  id: "ocean",
  sidebar: { width: "248px", icon: "56px" },
});
```

- The name has lowercase letters, digits and `-`, and starts with a letter. The class is `theme-<id>`; pass `className` for another one, a single class with `theme-` in it. Anything else throws an error.
- A variation that you leave out is the one of `classic`.
- It can come before or after the screen is drawn: the provider follows the registry.
- To register the same name again replaces the theme. What `getThemes()` and `getThemeOverrides()` give cannot be written on. `classic` and `middag` cannot be replaced: that throws an error, and so does a name that cannot be a class.
- A provider with a name that nobody registered looks like `classic`, and a warning in development says so.
- The themes of one plugin do not reach another plugin on the page, as long as each one brings its own React. Plugins that share one React share the themes too, and there the same name registered twice is replaced.

**The element you mount into has `class="middag-root"`.** Outside it only `classic` and `middag` have their colors, so a registered theme would look like `classic`, with its variations. `registerMountElement(el)` does not add the class.

```html
<div id="app" class="middag-root"></div>
```

The CSS of a theme is in [Custom Themes](#custom-themes).

### The variations

| Variation           | Values                                                     | `classic` and `middag` | Read by                                       |
| ------------------- | ---------------------------------------------------------- | ---------------------- | --------------------------------------------- |
| `sidebar.width`     | any CSS length                                             | `16rem`                | `SidebarProvider`                             |
| `sidebar.icon`      | any CSS length                                             | `3rem`                 | `SidebarProvider`                             |
| `badge.variant`     | `default`, `outline`, `soft`                               | `default`              | `Badge`                                       |
| `badge.rounded`     | `true`, `false`                                            | `true`                 | `Badge`                                       |
| `button.size`       | `auto` (each place has its own), `default`, `sm`           | `auto`                 | `Button`                                      |
| `tabs.variant`      | `auto` (each place has its own), `default`, `line`, `pill` | `auto`                 | `TabsList`, `SlidingTabsList`, the tabs block |
| `table.density`     | `compact`, `comfortable`, `spacious`                       | `comfortable`          | `DataTable`                                   |
| `table.stripedRows` | `true`, `false`                                            | `false`                | `DataTable`                                   |
| `card.bordered`     | `true`, `false`                                            | `true`                 | `Card`                                        |

What wins, in this order:

1. **What the page asks for.** `<Button size="lg">` is large in every theme, and `<Badge variant="success">` is solid.
2. **The theme.**
3. **The place.** The library gives its own buttons and badges a size and a variant in `defaultSize` and `defaultVariant`, and they hold only when the theme has none. Use them in a component of your own that has to follow the theme.

- `button.size` changes the buttons with text. A button with only an icon, and the smallest ones (`xs`), ask for their size and keep it.
- `badge.variant` keeps the tone and changes the style: with `outline`, a `success` badge is `success-outline`, and with `soft` it is `success-light`.
- `badge.rounded` set to `false` gives the small corner of the theme.
- `tabs.variant` changes the tabs. With `auto`, the tabs block has a line and a `TabsList` has the block. The small switch inside the date selector keeps its own.
- `card.bordered` set to `false` takes the border from a card in light mode only: in dark mode the card and the page are almost the same color, and the border stays. Give the page a `--background` that is different from `--card`. The cards of a card grid keep the border, which shows the one under the pointer.
- `table.density` is the height of the rows until the person chooses another one in the table, and that choice wins. The page can ask for its own with `density` and `stripedRows` on `DataTable`.
- The pill of a state in a table follows `badge.variant` and `badge.rounded`. It is already soft with `default`.
- The color of a state and the focus are the same in every theme.
- The contrast of your own colors is up to your CSS: check them in light and in dark mode, with 4.5:1 as the minimum for a text. A theme with no colors of its own has the default ones, which pass.

A component of your own reads them with `useThemeOverrides()`, also outside a provider:

```tsx
import { useThemeOverrides } from "@middag-io/react";

function Panel({ children }) {
  const { card } = useThemeOverrides();
  return <div className={card.bordered ? "border" : undefined}>{children}</div>;
}
```

### Switching themes

`useThemes()` gives every theme that can be chosen, the registered ones too, and `getThemes()` gives the same list outside React. Import the CSS of each theme that you offer, and change the class and the provider together:

```tsx
import { getThemes, MIDDAGThemeProvider, useThemes } from "@middag-io/react";

function ThemedApp() {
  const [theme, setTheme] = useState("classic");
  const themes = useThemes();

  useEffect(() => {
    for (const { className } of getThemes()) document.body.classList.remove(className);
    document.body.classList.add(`theme-${theme}`);
  }, [theme]);

  return (
    <MIDDAGThemeProvider theme={theme}>
      <select value={theme} onChange={(event) => setTheme(event.target.value)}>
        {themes.map(({ id }) => (
          <option key={id}>{id}</option>
        ))}
      </select>
      <App />
    </MIDDAGThemeProvider>
  );
}
```

### Theme architecture (3 layers)

1. **CSS tokens** (`@middag-io/react/themes/*.css`): colors, radius, shadows and fonts, under the class of the theme.
2. **Theme bridge** (built into `style.css`): reads the Tailwind `--color-*` tokens again at the class of the theme. Nothing to do.
3. **Variations** (`registerTheme` and `MIDDAGThemeProvider`): what the components choose.

---

## Custom Themes {#custom-themes}

Any consumer — Community or PRO — can create custom themes using CSS custom properties.

### Step 1: Import the base theme

In your application's main CSS file, import the MIDDAG theme before your overrides:

```css
@import "tailwindcss";
@import "@middag-io/react/theme.css";
```

This loads all design tokens into `:root` and registers the Tailwind `@theme` mappings.

### Step 2: Override specific tokens

After the import, redeclare any token you want to change:

```css
@import "tailwindcss";
@import "@middag-io/react/theme.css";

:root {
  /* Replace the default font stack */
  --font-sans: "Inter Variable", "Inter", ui-sans-serif, system-ui, sans-serif;

  /* Adjust the base radius for sharper corners */
  --radius: 0.375rem;

  /* Custom brand color */
  --primary: oklch(0.45 0.2 260);
  --primary-foreground: oklch(0.98 0 0);
}
```

### Step 3: Dark mode overrides

Override tokens specifically for dark mode using `.dark` on the root element:

```css
:root.dark,
[data-theme="dark"] {
  --primary: oklch(0.65 0.15 260);
  --primary-foreground: oklch(0.1 0.01 260);
  --background: oklch(0.1 0.015 280);
}
```

### Step 4: Scoped custom themes

Create named theme variants by nesting token overrides under a class:

```css
.theme-ocean {
  /* Colors */
  --primary: oklch(0.5 0.18 230);
  --primary-foreground: oklch(0.98 0 0);
  --primary-subtle: oklch(0.94 0.04 230);
  --accent: oklch(0.95 0.02 230);

  /* Shape — customize radius, density, shadows */
  --radius: 0.5rem;
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 8px;

  /* Sidebar */
  --sidebar: oklch(0.15 0.03 230);
  --sidebar-foreground: oklch(0.75 0.02 230);
  --sidebar-width: 256px;
}

.dark .theme-ocean,
[data-theme="dark"] .theme-ocean,
:where(.middag-root.theme-ocean, .theme-ocean .middag-root)[data-theme="dark"] {
  --primary: oklch(0.65 0.14 230);
  --primary-foreground: oklch(0.1 0.01 230);
  --background: oklch(0.12 0.01 230);
  --sidebar: oklch(0.1 0.02 230);
}
```

The third selector is needed: the library writes `data-theme="dark"` on the `.middag-root` element, and without it that element goes back to the default dark tokens when the class is on `<body>`.

Apply it to `<body>` so portals (toasts, modals) also pick up the tokens:

```html
<body class="theme-ocean">
  <div id="root" class="middag-root">...</div>
</body>
```

::: tip Tailwind utilities
Inside `.middag-root`, utilities like `bg-primary` follow the tokens of any class with `theme-` in it, and there is nothing to add. Outside it they follow only `classic` and `middag`, so that the classes of a host, like `wp-theme-x`, change nothing on its page.
:::

---

## Example: WordPress Plugin Theme {#wordpress-plugin-theme}

A WordPress plugin can override the default Figtree font and inject a brand color. Its PHP enqueues a stylesheet that sets:

```css
html .middag-root[data-middag-scope="your_plugin"] {
  /* Override the font stack to match WordPress admin */
  --font-sans:
    -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans, Ubuntu, Cantarell,
    "Helvetica Neue", sans-serif;

  /* Brand color injected via PHP from plugin settings */
  --middag-brand: oklch(0.45 0.12 264);
}
```

The `--middag-brand` custom property is special: the Tailwind `@theme` block maps `--color-primary` to `var(--middag-brand, var(--primary))`, so setting `--middag-brand` overrides the primary color without touching the base token. The library never declares `--middag-brand`, so a value set on `:root` still reaches every plugin; set it on one plugin's root to brand that plugin only.

#### Text on the brand color {#brand-foreground}

The text on the brand color (the main button, a solid badge, the chosen day of a calendar) follows `--middag-brand` by itself: the library calculates black or white, with a contrast of 4.5:1 or more on any solid color, in light and in dark mode. The hover of the button moves the fill away from that text.

`--middag-brand-foreground` is optional. When the page sets it, it wins over the calculated color, and the hover follows it. The library does not check its contrast. Set it in the same place as `--middag-brand`, on `:root` or on one plugin's root:

```css
html .middag-root[data-middag-scope="your_plugin"] {
  --middag-brand: #ffd500;
  --middag-brand-foreground: #1a1a1a; /* optional */
}
```

- With no `--middag-brand`, the text is `--primary-foreground`, as the theme sets it.
- Text and icons **in** the brand color (the active tab and its line, links, the chosen option of a filter) use a shade of the brand: darker in light mode, lighter in dark mode, and the brand itself when it already reads. It reaches 4.5:1 on the backgrounds of the library. A page that changes those backgrounds has to check it.
- The focus ring (`--ring`) and the active item of the sidebar do not follow the brand.
- The theme `middag` follows the brand where the browser can calculate. In an older one it keeps its own cyan in light mode.
- The calculation uses relative colors: Chrome and Edge 119, Firefox 128, Safari 18. An older browser keeps the text color and the hover of the theme, and `--middag-brand-foreground` still sets the text there.

PHP injection example:

```php
// In your plugin's enqueue callback:
$brand = get_option('middag_brand_color', 'oklch(0.45 0.12 264)');
wp_add_inline_style('middag-react', ":root { --middag-brand: {$brand}; }");
```

---

## Host Integration {#host-integration}

When MIDDAG UI runs inside a host application (WordPress admin, Moodle), the host's fixed header and sidebar occupy screen space. Two CSS custom properties let the MIDDAG layout account for this:

| Property               | Purpose                            | Example                                                      |
| ---------------------- | ---------------------------------- | ------------------------------------------------------------ |
| `--host-header-height` | Height of the host's fixed top bar | `32px` (WP admin bar), `50px` (Moodle navbar)                |
| `--host-sidebar-width` | Width of the host's fixed sidebar  | `160px` (WP expanded), `36px` (WP collapsed), `0px` (Moodle) |

The MIDDAG sidebar positions itself using these values:

```css
.middag-sidebar {
  top: var(--host-header-height, 0px);
  height: calc(100svh - var(--host-header-height, 0px));
  left: var(--host-sidebar-width, 0px);
}
```

Set these properties in your host adapter or inline style:

```css
:root {
  --host-header-height: 32px; /* WordPress admin bar */
  --host-sidebar-width: 160px; /* WordPress sidebar (expanded) */
}

/* When WP sidebar is collapsed */
.folded :root {
  --host-sidebar-width: 36px;
}
```

For Moodle, `--host-header-height` is typically `50px` and `--host-sidebar-width` is `0px` (Moodle uses a top navigation, not a sidebar).

### The brand and the font of the host {#host-brand-and-font}

A plugin can take the main color and the font of the host theme. Both are CSS custom properties, so there is nothing to build. This is the example for Moodle, whose names change between versions:

| What       | Moodle 4.5                 | Moodle 5.3              | Variable of the library |
| ---------- | -------------------------- | ----------------------- | ----------------------- |
| Main color | `--primary`                | `--bs-primary`          | `--middag-brand`        |
| Font       | `--font-family-sans-serif` | `--bs-body-font-family` | `--font-sans`           |

```css
/* On the page, where the names are still the host's. */
:root {
  --yourplugin-brand: var(--bs-primary, var(--primary));
}

html .middag-root[data-middag-scope="local_yourplugin"] {
  --middag-brand: var(--yourplugin-brand);
  --font-sans: var(--bs-body-font-family, var(--font-family-sans-serif));
}
```

- **Read `--primary` on `:root`, never on the root of the plugin.** Moodle 4.5 and the library use the same name. On the root of the plugin it is already the color of the library, and `--primary: var(--primary)` points to itself and leaves the buttons with no fill.
- This needs the build with [`cssIsolate`](#plugin-scope). Without it the library declares its own `--primary` on `:root`.
- The text on the color [follows it](#brand-foreground), and so do the links and the active tab.
- A host theme may keep its main color somewhere else. Then `--bs-primary` has the default of Moodle: check each theme that you support.
- For the background, the border and the corners, set `--background`, `--card`, `--border` and `--radius` in the same rule. Check the contrast, in light and in dark mode.

### Plugin scope {#plugin-scope}

Two plugins on one host page, from one vendor or several and on different versions of this package, each ship their own copy of the CSS. The host build scopes that copy to the plugin:

```ts
// vite.config.ts of the plugin
cssIsolate({ scope: "local_yourplugin" }); // the plugin's component name
```

```html
<div class="middag-root" data-middag-scope="local_yourplugin">…</div>
```

- Every rule, the token blocks and Tailwind's `@layer theme` land on `.middag-root[data-middag-scope="local_yourplugin"]` (specificity (0,2,0)). The stable class stays, so a host rule on `.middag-root` still matches every plugin.
- Rules about the host page stay global: a selector that starts at the document with a qualifier or a combinator (`body.middag-active #middag-app`, `html.x …`, `body > …`) is not scoped. To keep any other rule global, precede it with `/*! middag-isolate: global */`.
- The appearance switch is global: `html.dark` (or `.dark` on an ancestor) and `data-theme="dark"`. Each plugin's tokens read it inside their scope.
- Portals mount into `#middag-portals-<scope>`, which carries the scope and the theme of the same plugin's root.
- A host overrides one plugin's tokens with `html .middag-root[data-middag-scope="local_yourplugin"] { … }`, and its dark values with `html.dark .middag-root[data-middag-scope="local_yourplugin"] { … }`. Both win whatever the load order.
- The host calls `registerMountElement(el)` with the element it passes to `createRoot`, and the scope is read from it. The call does not add the class: the element has it already.

The full contract is in `API-STABILITY.md` (The root contract).

### Host CSS isolation {#host-css-isolation}

The library's Tailwind rules live in cascade layers (`theme`, `base`, `components`, `utilities`). Host CSS (Moodle Boost, WordPress admin) is unlayered, and an unlayered rule beats every layered rule whatever its specificity: Boost's reboot `header { display: block }` used to beat the `flex` utility on the shell header.

`style.css` therefore ships one unlayered rule:

```css
.middag-root *,
.middag-root ::before,
.middag-root ::after,
.middag-root ::placeholder,
.middag-root ::marker,
.middag-root ::file-selector-button {
  all: revert-layer;
}
```

Inside `.middag-root` it rolls every unlayered declaration it outranks back to the library layers. Where the library sets nothing for a property, the value comes from inheritance, presentation attributes (SVG `fill`, `stroke`, `width`) or the browser default. The rule:

- does not reset custom properties, `!important` declarations or inline `style` attributes;
- does not change anything outside `.middag-root`;
- comes before the library's own unlayered host compatibility rules (skip link, page title, sidebar), which win over it by order.

What still wins over the library inside the root:

| Host rule                            | Example                                                       | Result                                                         |
| ------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------- |
| Type selector, (0,0,1)               | `header { display: block }`                                   | Loses, wherever it loads                                       |
| Class or attribute selector, (0,1,0) | `.card { display: block }`                                    | Loses only if the host stylesheet loads **before** `style.css` |
| (0,1,1) or more                      | `input[type="text"]`, `a:hover`, `button:not(:disabled)`      | Wins                                                           |
| Any `!important` declaration         | Bootstrap utilities such as `.px-3`, `.bg-primary`, `.border` | Wins                                                           |

Unlayered CSS that a consumer writes for elements inside `.middag-root` now loses to the library's layers unless it has specificity (0,2,0) or more, or is put in a cascade layer.

#### Load order {#host-css-load-order}

The (0,1,0) case depends on the library stylesheet loading after the host's:

- **Moodle 4.5.** `$PAGE->requires->css()` adds a sheet after the theme sheets: `page_requirements_manager::get_css_code()` prints `cssthemeurls + cssurls`, theme first (`lib/classes/output/requirements/page_requirements_manager.php`). Load the library stylesheet this way, in the head; a `<link>` printed in the page body is not supported. A plugin `styles.css` does **not** load after the theme: Moodle builds the theme bundle as plugin sheets first, then the theme SCSS (`theme_config::get_css_files()`, `lib/classes/output/theme_config.php`), so Boost's class rules load after it and win.
- **WordPress admin (6.x, 7.x).** `admin-header.php` enqueues the core `colors` style (which pulls `wp-admin` and `buttons`) before it fires `admin_enqueue_scripts`, and `print_admin_styles()` on `admin_print_styles` prints the queue in that order. With script concatenation, the core `load-styles.php` link is printed before the other handles. A plugin's `wp_enqueue_style()` from `admin_enqueue_scripts` therefore loads after the core admin CSS. Other plugins' styles can still load after it.

#### Browser support {#host-css-browser-support}

`revert-layer` ships in Chrome and Edge 99, Firefox 97 and Safari 15.4 (iOS 15.4), all from early 2022. Moodle 4.5 supports standards-compliant browsers kept up to date, and WordPress supports the last two versions of the major browsers, so every supported browser has it. A browser without it drops the declaration and renders as before this rule.

#### Portals

Every portal the library opens renders inside `#middag-portals`, which carries
`.middag-root`. **The library creates that node itself** — the host does not
need to mount a container, and a host that used to create one keeps working
(the existing node is reused).

Anything you portal yourself should go there too:

```tsx
import { getPortalContainer } from "@middag-io/react";

createPortal(<MyOverlay />, getPortalContainer());
```

#### Not covered

- `::selection`. Highlight pseudo-elements inherit from the ancestor's highlight
  style, so reverting the direct declaration lets the host's value arrive again
  by inheritance. Covered in Firefox only; not a promise.
- UA-internal pseudo-elements reached through a vendor prefix (`::-webkit-*`).
- Bootstrap utility classes whose names match Tailwind's (`px-3`, `bg-primary`, `border`) are `!important` in Moodle Boost and still win.

---

## Density {#density}

The DataTable component supports three density levels that control row height:

| Level         | Row Height | Use Case                                            |
| ------------- | ---------- | --------------------------------------------------- |
| `compact`     | `32px`     | Dense data views, power users, maximum rows visible |
| `comfortable` | `40px`     | Default — balanced readability and density          |
| `spacious`    | `48px`     | Touch-friendly, accessibility, relaxed scanning     |

The density toggle is built into the DataTable toolbar and sets one of these levels. Until the person uses it, the table has the `density` that the page asks for, or the one of the [theme](#register-a-theme): `comfortable` with no theme, `classic` or `middag`.

---

## Appearance Modes {#appearance-modes}

The theme system supports three appearance modes:

- **system** — auto-detects from the host application (Moodle/WP) or falls back to OS `prefers-color-scheme`.
- **light** — forces light mode regardless of host or OS preference.
- **dark** — forces dark mode regardless of host or OS preference.

Users can override via the appearance toggle in the sidebar footer, which cycles through System > Light > Dark > System.

## Appearance API {#appearance-api}

Import these functions from `@middag-io/react` to control the theme programmatically:

| Function                   | Signature                           | Description                                                                                     |
| -------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| `getStoredAppearance()`    | `() => Appearance`                  | Read the stored preference from localStorage. Returns "system", "light", or "dark".             |
| `setAppearance(pref)`      | `(Appearance) => void`              | Persist preference and apply the resolved theme to DOM immediately.                             |
| `cycleAppearance()`        | `() => Appearance`                  | Cycle to the next mode (system > light > dark > system) and return the new value.               |
| `getEffectiveTheme(pref)`  | `(Appearance) => "light" \| "dark"` | Resolve a preference to the effective theme. For "system", consults host then OS.               |
| `applyTheme(theme)`        | `("light" \| "dark") => void`       | Apply a theme to DOM: sets data-theme on .middag-root elements and toggles .dark on `<html>`.   |
| `toggleDir()`              | `() => "ltr" \| "rtl"`              | Toggle document direction between LTR and RTL. Persists choice in localStorage.                 |
| `initDir()`                | `() => void`                        | Restore persisted direction on page load.                                                       |
| `onSystemThemeChange(cb?)` | `(cb?: () => void) => () => void`   | Listen for OS theme changes. Only reacts when preference is 'system'. Returns cleanup function. |

### Example

```tsx
import { cycleAppearance, getStoredAppearance } from "@middag-io/react";

function ThemeToggle() {
  const [mode, setMode] = useState(getStoredAppearance());

  return (
    <button onClick={() => setMode(cycleAppearance())}>
      {mode === "system" ? "System" : mode === "light" ? "Light" : "Dark"}
    </button>
  );
}
```

## useIsDark Hook {#useisdark-hook}

The `useIsDark` hook provides a reactive boolean that updates whenever the theme changes. It uses `useSyncExternalStore` with a MutationObserver on `<html>` to detect class changes:

```tsx
import { useIsDark } from "@middag-io/react";

function MyComponent() {
  const isDark = useIsDark();
  return (
    <div style={{ background: isDark ? "#1a1a1a" : "#ffffff" }}>
      Current theme: {isDark ? "dark" : "light"}
    </div>
  );
}
```

::: tip Prefer Tailwind classes
In most cases you can use Tailwind `dark:` prefix classes instead of `useIsDark`. The hook is mainly useful when you need to pass theme information to third-party libraries or canvas-based components.
:::

## Host Theme Detection {#host-theme-detection}

When appearance is set to `system`, the theme engine detects the host application's theme before falling back to OS preference:

- **Moodle** — checks `<html data-theme>`, `.theme-dark` class, and Boost CSS variables.
- **WordPress** — checks `body.admin-color-*` classes and `<html class="dark">`.
- **Fallback** — OS `prefers-color-scheme: dark` media query.

::: info Read-only detection
Host theme detection is read-only. MIDDAG never modifies the host page's own classes or attributes — it only reads them to determine the current theme.
:::

## RTL Support {#rtl-support}

Full right-to-left support is built in:

- `toggleDir()` switches between LTR and RTL, persisting in localStorage.
- `initDir()` restores persisted direction on page load.
- Tailwind RTL utilities (`rtl:` prefix) work automatically.

```ts
import { initDir, toggleDir } from "@middag-io/react";

// On app load, restore persisted direction
initDir();

// Toggle on user action
const newDir = toggleDir();
console.log("Direction:", newDir); // 'rtl' or 'ltr'
```

## Types

```ts
type Appearance = "system" | "light" | "dark";
type EffectiveTheme = "light" | "dark";
type AsyncStringResolver = (key: string, component?: string) => Promise<string>;
```

## Design decision tokens and utilities

`src/base/theme/design-tokens.css` (imported by `style.css` and `theme.css`) adds
the tokens from the MIDDAG design decisions. Hosts that build their own Tailwind
with `theme.css` get the utilities on demand:

| Group             | Tokens                                                                                                          | Utilities                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typography        | `--type-*-size`, `--type-*-line`, `--type-weight-*`                                                             | `type-heading-2xl` … `type-heading-2xs`, `type-body-lg`, `type-body`, `type-body-sm`, `type-label`, `type-metric-lg/md/sm`, `type-code-block`, `type-code-inline` |
| Radius scale      | `--radius-small`, `--radius-medium`, `--radius-large`, `--radius-round` (from the theme's `--radius`)           | `rounded-small`, `rounded-medium`, `rounded-large`, `rounded-round`                                                                                               |
| Highlight colors  | `--highlight-1` … `--highlight-9`, each with `-subtle`, `-border`, `-text`                                      | `tag-highlight-1` … `tag-highlight-9`                                                                                                                             |
| State and layout  | `--opacity-disabled`, `--border-width`, `--border-width-selected`, `--border-width-focused`, `--content-narrow` | `opacity-disabled`, `max-w-content`, `max-w-content-narrow`                                                                                                       |
| Motion and layers | the existing `--duration-*` and `--z-*`                                                                         | `duration-fast/normal/moderate/slow`, `z-sticky` … `z-command`                                                                                                    |
| Dialog widths     | `--dialog-width-sm/md/lg/xl` (400, 600, 800, 968px), `--dialog-padding`                                         | used by `dialogSizeClass`                                                                                                                                         |

Highlight colors have no meaning: use them to tell apart things of the same
kind (categories, tags, projects), never for status. Each theme sets its own
nine on its theme class; the defaults are the classic theme's.

`src/base/theme/component-decisions.css` (in `style.css`) adjusts the ReUI
primitives through their `data-slot` attributes without editing them: a 2px
focus ring drawn over the border (one ring on compound fields, none on
`InputPlain`), flat cards, bordered subtle badges, toasts colored by type,
open/close motion on Sheet, and appear/progress motion on Timeline. All motion
uses transform and opacity and respects `prefers-reduced-motion`.
