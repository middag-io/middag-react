# Moodle Integration

Integrate MIDDAG React UI into a Moodle plugin with the [`middag-io/moodle`](https://github.com/middag-io/middag-php-moodle) adapter, the [`middag-io/ui`](https://github.com/middag-io/middag-php-ui) page builders and Inertia.js.

## Prerequisites

- **Moodle 4.5 to 5.3** and **PHP 8.3+**
- `middag-io/moodle` and `middag-io/ui` installed with Composer in your plugin
- A kernel and a composition root of your plugin. The adapter documents their shape, and [moodle-local_middagboilerplate](https://github.com/middag-io/moodle-local_middagboilerplate) is a whole plugin to start from
- **Node.js 22+** and npm for the frontend build

## Install @middag-io/react in your plugin {#install}

Navigate to your plugin's UI directory and install the package:

```bash
cd /path/to/moodle/local/your_plugin/ui
npm install @middag-io/react@rc @middag-io/react-inertia@rc @inertiajs/react @inertiajs/core react react-dom
```

The `@rc` is needed [while 2.0.0 is not stable](/getting-started#release-candidate).

::: tip Monorepo setup
If your plugin uses a monorepo or workspace layout, install at the workspace root and let the package manager hoist the dependency.
:::

## Vite Config {#vite-config}

Add Vite to the `ui/` directory:

```bash
npm install -D vite @vitejs/plugin-react
```

The build writes `dist/app.js`, an ES module, and `dist/app.css` in the plugin:

```ts
// ui/vite.config.ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [react()],
    base: './', // lazy chunks load from beside app.js, under any wwwroot
    build: {
        outDir: '../dist',
        emptyOutDir: true,
        cssCodeSplit: false,
        rollupOptions: {
            input: 'src/main.tsx',
            output: {
                // Moodle pages have RequireJS: hide its global `define` from the bundle.
                banner: 'var define;',
                entryFileNames: 'app.js',
                chunkFileNames: '[name]-[hash].js',
                assetFileNames: (asset) =>
                    asset.names.some((name) => name.endsWith('.css')) ? 'app.css' : '[name]-[hash][extname]',
            },
        },
    },
});
```

The adapter calls the AMD module `local_yourplugin/inertia_app` on the page, and your module loads those two files: copy [the one of the boilerplate](https://github.com/middag-io/moodle-local_middagboilerplate/blob/main/amd/src/inertia_app.js), with its build in `amd/build/`.

::: info Moodle AMD modules
The bundle is not an AMD module: it cannot `import` `core/str` and the others. Ask RequireJS for them with `window.require`, as the entry point below does.
:::

## Entry Point {#entry-point}

Create your app entry point. Call `registerDefaults()` to populate registries, then set up the Moodle string resolver for i18n:

```tsx
// ui/src/main.tsx
import { ContractPage, registerDefaults, type PageContract } from '@middag-io/react';
import { I18nProvider, TransportErrorReporter } from '@middag-io/react';
import { connect } from '@middag-io/react-inertia/moodle';
import '@middag-io/react/style.css';

registerDefaults();
connect(); // before createInertiaApp()

declare global {
    interface Window {
        require: (modules: string[], done: (...loaded: any[]) => void, fail: (error: unknown) => void) => void;
    }
}

// Moodle strings come from core/str, which RequireJS loads
const moodleResolver = (key: string, component: string) =>
    new Promise<string>((resolve, reject) => {
        window.require(['core/str'], (str) => str.get_string(key, component).then(resolve, reject), reject);
    });

export function MoodlePage({ contract }: { contract: PageContract }) {
    return (
        <I18nProvider asyncResolver={moodleResolver}>
            <TransportErrorReporter>
                <ContractPage contract={contract} />
            </TransportErrorReporter>
        </I18nProvider>
    );
}
```

`MoodlePage` is rendered inside `<InertiaProvider>`, in the `setup` of `createInertiaApp()`. The whole entry file is in [The Connector](/guides/transport#inertia). The mount element of Moodle has the id `app`, unless your composition root sets another `InertiaConfiguration::$appId` (the boilerplate sets `middag-app`): give the same one to `createInertiaApp({ id })`.

::: tip Pre-loaded strings
For performance, pre-load frequently used strings via Inertia shared props (`theme.strings`). The async resolver is a fallback for keys not included in the initial payload.
:::

## PHP Controller {#php-controller}

A controller extends the adapter's `AbstractController`, builds the page with the `middag-io/ui` builders and returns it with `inertia()`:

```php
<?php
// classes/app/DashboardController.php

namespace local_yourplugin\app;

use Middag\Framework\Http\Attribute\Auth;
use Middag\Framework\Http\Inertia\InertiaResponse;
use Middag\Moodle\Http\Controller\AbstractController;
use Middag\Ui\Block\BlockBuilder;
use Middag\Ui\Page\PageBuilder;
use Symfony\Component\Routing\Attribute\Route;

#[Auth(login: true, capabilities: ['local/yourplugin:view'])]
#[Route(name: 'dashboard_')]
final class DashboardController extends AbstractController {
    #[Route('/dashboard', name: 'index', methods: ['GET'])]
    public function index(): InertiaResponse {
        $title = get_string('dashboard', 'local_yourplugin');
        $this->setPageTitle($title);
        $this->setPageHeading($title);

        $contract = PageBuilder::page('yourplugin.dashboard')
            ->shell('basic')
            ->layout('stack')
            ->title($title)
            ->region('content', [
                BlockBuilder::metricCard('users', $this->countUsers(), get_string('users')),
            ])
            ->build();

        return $this->inertia('Dashboard', ['contract' => $contract]);
    }

    private function countUsers(): int {
        global $DB;

        return $DB->count_records('user', ['deleted' => 0]);
    }
}
```

`'Dashboard'` is the name your `resolve` receives in the [entry file](#entry-point), and `contract` is the prop that reaches `ContractPage`. The capability is declared in `db/access.php` and the title in the language file, as in any plugin.

A route is not found by itself. The composition root of your plugin gives each controller to the router:

```php
$router->scanAnnotations($container, DashboardController::class);
```

The page then answers at `/local/yourplugin/index.php/dashboard`, through the entry point of the plugin:

```php
<?php
// index.php

require_once(__DIR__ . '/../../config.php');

\local_yourplugin\app\Kernel::handle();
```

## Boost Header Integration {#boost-header}

Moodle's Boost theme provides a top header bar (~50px) for global navigation, user menu, and messaging. The MIDDAG sidebar renders below it:

- Boost header occupies the top **50px** of the viewport
- MIDDAG sidebar and content render in the remaining space below
- The CSS custom property `--host-header-height: 50px` is set automatically by the host adapter
- Sidebar height is `calc(100vh - var(--host-header-height))`

::: warning Do NOT replace the Boost header
The Boost header is Moodle's primary navigation — it contains the site menu, course switcher, messaging, and user profile. Never hide, overlay, or replace it. MIDDAG renders exclusively in the content area below.
:::

::: tip Load style.css after the theme
Load the library stylesheet in the page head with `$PAGE->requires->css()`, called before `$OUTPUT->header()`. Do not ship it as the plugin's `styles.css`: Moodle puts plugin `styles.css` files before the Boost SCSS in the theme bundle, so Boost class rules would beat the library inside `.middag-root`. A `<link>` printed in the page body is not supported either. See [Host CSS isolation](/guides/theme#host-css-isolation).
:::

## i18n with core/str {#i18n}

Moodle uses `get_string(key, component)` for translations. The MIDDAG i18n system bridges this with two strategies:

1. **Pre-loaded strings** — common strings sent via Inertia shared props (`theme.strings`). These are available synchronously via `t(key)`.

2. **Async resolver** — for strings not in the initial payload, the async resolver calls `core/str.get_string()` and caches the result in React state.

```php
// Pre-loading strings in PHP
// Where your plugin builds the shared props
$shared['theme']['strings'] = [
    'dashboard'       => get_string('dashboard', 'local_yourplugin'),
    'save'            => get_string('save', 'local_yourplugin'),
    'cancel'          => get_string('cancel', 'moodle'),
    'confirm_delete'  => get_string('confirm_delete', 'local_yourplugin'),
];
```

::: tip Batch pre-loading
Pre-load all strings used on the current page. The async resolver is a safety net, not the primary path. Each async call is a separate HTTP request to Moodle.
:::
