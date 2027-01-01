# WordPress Integration

Integrate MIDDAG React UI into a WordPress admin plugin using Inertia.js and the host adapter system.

## Prerequisites

- **WordPress 7.0 to 7.2** and **PHP 8.3+**
- [`middag-io/wordpress`](https://github.com/middag-io/middag-php-wordpress) and [`middag-io/ui`](https://github.com/middag-io/middag-php-ui) installed with Composer in your plugin
- A kernel of your plugin. The adapter documents its shape, and [wp-plugin-middag-boilerplate](https://github.com/middag-io/wp-plugin-middag-boilerplate) is a whole plugin to start from
- **Node.js 22+** and npm for the frontend build

## Install {#install}

Navigate to your plugin's UI directory and install the package:

```bash
cd /path/to/wp-content/plugins/your-plugin/ui
npm install @middag-io/react@rc @middag-io/react-inertia@rc @inertiajs/react @inertiajs/core react react-dom
```

The `@rc` is needed [while 2.0.0 is not stable](/getting-started#release-candidate).

## Vite Config {#vite-config}

Configure Vite to output a manifest for WordPress asset enqueuing:

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    build: {
        outDir: '../assets/dist',
        manifest: true,
    },
});
```

::: tip Asset enqueuing
Use the Vite manifest (`manifest.json`) to resolve hashed filenames when calling `wp_enqueue_script()` and `wp_enqueue_style()` in PHP.
:::

::: tip Load order
Enqueue the stylesheet from `admin_enqueue_scripts`: WordPress prints it after the core admin CSS, so host class rules lose to the library inside `.middag-root`. Core form rules such as `input[type="text"]` have a higher specificity and still apply. See [Host CSS isolation](/guides/theme#host-css-isolation).
:::

## Entry Point {#entry-point}

Create your app entry point. WordPress plugins typically build as IIFE (single JS file) via `wp_enqueue_script()`. Use **selective registration** instead of `registerDefaults()` to avoid bundling heavy dependencies.

```tsx
// main.tsx
import '@middag-io/react/style.css';
import './theme.css';  // Token overrides of your plugin
import { connect, InertiaProvider } from '@middag-io/react-inertia/wordpress';

import {
  ContractPage, I18nProvider,
  registerShell, registerLayout, registerBlock,
  ImmersiveShell, StackLayout, SidebarLayout, DashboardLayout,
  DenseTableBlock, MetricCardBlock, EmptyStateBlock,
  FormPanelBlock, DetailPanelBlock, ActivityTimelineBlock,
  TabbedPanelBlock, WorkflowProgressBlock,
} from '@middag-io/react';

// Selective registration -- only blocks this plugin uses
registerShell('immersive', ImmersiveShell);
registerLayout('stack', StackLayout);
registerLayout('sidebar', SidebarLayout);
registerLayout('dashboard', DashboardLayout);
registerBlock('dense_table', DenseTableBlock);
registerBlock('metric_card', MetricCardBlock);
registerBlock('empty_state', EmptyStateBlock);
registerBlock('form_panel', FormPanelBlock);
registerBlock('detail_panel', DetailPanelBlock);
registerBlock('activity_timeline', ActivityTimelineBlock);
registerBlock('tabbed_panel', TabbedPanelBlock);
registerBlock('workflow_progress', WorkflowProgressBlock);

// WordPress i18n resolver
const wpResolver = async (key: string) => {
    return wp.i18n.__(key, 'your-plugin-textdomain');
};

connect(); // before createInertiaApp(): see /guides/transport#inertia

// Render (inside <App> of Inertia)
<InertiaProvider>
    <I18nProvider asyncResolver={wpResolver}>
        <ContractPage contract={contract} />
    </I18nProvider>
</InertiaProvider>
```

::: info wp.i18n
WordPress ships `wp.i18n` globally when you enqueue the `wp-i18n` script dependency. The resolver wraps `__()` for MIDDAG's async interface.
:::

::: info Pro — the rich `ProductShell`
The Community engine exports `BasicShell` and `ImmersiveShell` (used above). The richer `ProductShell` — sidebar nav, command palette, inspector, help panel — is **Pro-only**: it lives in `@middag-io/react-pro` and registers via `registerProDefaults()` from `@middag-io/react-pro/runtime` (which registers the `product` shell key plus the Pro blocks). A Pro-tier consumer calls `registerProDefaults()` instead of registering the shell by hand, then sends `'shell' => 'product'` from PHP. Pro packages ship from GitHub Packages (restricted) — see the `create-middag-ui` Pro scaffold.
:::

::: warning Do NOT use registerDefaults() in IIFE builds
`registerDefaults()` registers all blocks including lazy-loaded ones that pull in large dependencies. With `inlineDynamicImports: true` (required for WordPress enqueue), these get inlined into the bundle even if unused. Use selective registration to keep the bundle lean.

The same holds for the lazy form fields (`date`, `phone`, `document`, `date_range` and `richtext`, which carries the Lexical editor): they are inlined into the IIFE bundle whenever `FormField` is in the build graph, that is, when you register `form_panel` or use a component that imports it, such as the inline editable panel. A build that never reaches `FormField` does not carry them.
:::

### Vite IIFE config

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    build: {
        outDir: '../assets/dist',
        rollupOptions: {
            output: {
                format: 'iife',
                entryFileNames: 'app.js',
                inlineDynamicImports: true,
            },
        },
    },
});
```

::: tip Asset enqueuing
With IIFE output, enqueue the single `app.js` file directly — no manifest needed.
:::

## WP Admin Chrome {#wp-admin-chrome}

WordPress admin has a fixed chrome that MIDDAG renders within:

- **Admin bar** — 32px fixed top bar with site links, user menu, and notifications
- **Admin sidebar** — 160px wide (collapses to 36px on narrow screens or when toggled)
- **Content area** — MIDDAG renders here, to the right of the WP sidebar and below the admin bar

CSS custom properties are set automatically by the host adapter:

```css
--host-header-height: 32px;   /* WP admin bar */
--host-sidebar-width: 160px;  /* WP sidebar (expanded) */
--host-sidebar-width: 36px;   /* WP sidebar (collapsed) */
```

::: warning The WP admin bar and sidebar are permanent
The WordPress admin bar and sidebar are always visible in the admin area. Design your MIDDAG pages within their frame — never attempt to hide or override them.
:::

## PHP Controller {#php-controller}

A controller extends the adapter's `AbstractWpController`, builds the page with the `middag-io/ui` builders and returns it with `render()`:

```php
<?php
// src/UI/DashboardController.php

namespace Acme\YourPlugin\UI;

use Middag\Ui\Block\BlockBuilder;
use Middag\Ui\Page\PageBuilder;
use Middag\WordPress\Http\Controller\AbstractWpController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class DashboardController extends AbstractWpController
{
    #[Route('/', name: 'dashboard_index', methods: ['GET'])]
    public function index(): Response
    {
        $contract = PageBuilder::page('yourplugin.dashboard')
            ->shell('immersive')
            ->layout('stack')
            ->title(__('Dashboard', 'your-plugin'))
            ->region('content', [
                BlockBuilder::metricCard('users', count_users()['total_users'], __('Users', 'your-plugin')),
            ])
            ->build();

        return $this->render('Dashboard', ['contract' => $contract]);
    }
}
```

`'Dashboard'` is the name your `resolve` receives in the entry file, and `contract` is the prop that reaches `ContractPage`.

The kernel of your plugin adds the menu page, answers its requests and loads the bundle. `MANAGE_KEY` is the capability key that the kernel's capability map turns into a WordPress capability:

```php
// src/Core/Kernel.php, inside your WpKernel

protected function wire(): void
{
    $this->on('admin_menu', static function (): void {
        self::get(WpRouter::class)->scanAnnotations(self::container(), DashboardController::class);
        self::get(AdminRouteRegistrar::class)->register(
            new MenuPage('Your plugin', 'Your plugin', self::MANAGE_KEY),
            [],
        );
    });

    // Answers the request of the page, before WordPress prints the admin.
    $this->on('admin_init', static fn () => self::handle());

    $this->on('admin_enqueue_scripts', static function (string $hook): void {
        if (!\in_array($hook, self::get(AdminRouteRegistrar::class)->pageHookSuffixes(), true)) {
            return;
        }

        $assets = plugin_dir_url(self::plugin()->pluginFile) . 'assets/dist/';
        wp_enqueue_script(self::COMPONENT, $assets . 'app.js', [], '1.0.0', true);
        wp_enqueue_style(self::COMPONENT, $assets . 'style.css', [], '1.0.0');
    });
}

protected static function hostEntries(): array
{
    return [DashboardController::class];
}
```

::: warning A form needs the nonce
The kernel refuses a `POST`, `PUT`, `PATCH` or `DELETE` that does not send the page's nonce back in the `X-WP-Nonce` header, and `connect()` does not add it. The nonce is the shared prop `csrfToken`: [the boilerplate sends it from its entry file](https://github.com/middag-io/wp-plugin-middag-boilerplate/blob/main/ui/src/app/nonce.ts).
:::

## Host Theme Detection {#theme-detection}

MIDDAG automatically detects the WordPress admin color scheme and adapts:

- **Dark mode detection** — reads `body.admin-color-*` classes to determine the active color scheme
- **Known schemes** — `admin-color-default`, `admin-color-light`, `admin-color-modern`, etc. are mapped to light/dark mode
- **Manual override** — users can toggle appearance mode via the sidebar footer toggle, overriding auto-detection
- **CSS variables** — MIDDAG's design tokens adapt to the host theme via `data-theme` attribute on the root element

::: info Appearance toggle
The sidebar footer includes an appearance toggle (sun/moon icon) that lets users switch between light and dark mode regardless of the WordPress admin scheme.
:::
