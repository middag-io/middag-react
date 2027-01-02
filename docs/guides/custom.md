# Custom Host Integration

Integrate MIDDAG React UI into any application, beyond Moodle and WordPress. With Inertia.js the connector is ready; without it you give [one of your own](/guides/transport#custom).

## Overview

MIDDAG React UI is host-agnostic by design. The contract-driven architecture means the frontend does not care where the `PageContract` JSON comes from. Any backend that can:

1. Serve a page as JSON, with Inertia.js or [another connector](/guides/transport#custom)
2. Build a `PageContract` JSON object
3. Provide shared props (navigation, auth, theme)

...can use MIDDAG React UI as its frontend.

## Minimal Setup

### 1. Install

```bash
npm install @middag-io/react@rc @middag-io/react-inertia@rc react react-dom @inertiajs/react @inertiajs/core
```

### 2. Entry Point

```tsx
// main.tsx
import { ContractPage, registerDefaults, type PageContract } from '@middag-io/react';
import { I18nProvider, TransportErrorReporter } from '@middag-io/react';
import '@middag-io/react/style.css';

registerDefaults();
// Then connect Inertia: /guides/transport#inertia. Call describeHostPage() after
// connect() to say where the top bar of your application is.

// Your custom i18n resolver
const myResolver = async (key: string) => {
    const response = await fetch(`/api/translations/${key}`);
    const data = await response.json();
    return data.value;
};

export function App({ contract }: { contract: PageContract }) {
    return (
        <I18nProvider asyncResolver={myResolver}>
            <TransportErrorReporter>
                <ContractPage contract={contract} />
            </TransportErrorReporter>
        </I18nProvider>
    );
}
```

### 3. Host Adapter CSS Variables

Set these CSS custom properties on your host page so MIDDAG can position itself correctly within your application chrome:

```css
:root {
    --host-header-height: 0px;   /* Height of your app's fixed header */
    --host-sidebar-width: 0px;   /* Width of your app's fixed sidebar */
}
```

If your application has no fixed chrome, set both to `0px` and MIDDAG will occupy the full viewport.

## Shared Props Contract

MIDDAG expects these shared props on every page:

```ts
interface SharedProps {
    navigation?: NavigationTree;  // Sidebar tree
    auth?: {
        id: string;
        name: string;
        email?: string;
        avatarUrl?: string;
        capabilities: string[];
        logoutUrl?: string;
    };
    theme?: {
        strings?: Record<string, string>;  // Pre-loaded i18n strings
        appearance?: 'system' | 'light' | 'dark';
    };
    flash?: {              // each level is a list, one toast per message
        success?: string[];
        error?: string[];
        info?: string[];
        warning?: string[];
    };
    errors?: FormErrors | FormErrorBags;
    csrfToken?: string;
    locale?: string;     // e.g. 'en', 'pt-BR'
    scope?: Record<string, unknown>;
}
```

## Custom Providers

If you are not using Inertia.js, `TransportProvider` gives the page to the provider stack, over [a connector of your own](/guides/transport#custom):

```tsx
import {
    I18nProvider,
    AuthProvider,
    FlashProvider,
    ScopeProvider,
    ProgressProvider,
    TransportProvider,
} from '@middag-io/react';

function App({ page, children }) {
    return (
        <TransportProvider transport={transport} page={page}>
            <I18nProvider asyncResolver={resolver}>
                <AuthProvider>
                    <ScopeProvider>
                        <FlashProvider>
                            <ProgressProvider>
                                {children}
                            </ProgressProvider>
                        </FlashProvider>
                    </ScopeProvider>
                </AuthProvider>
            </I18nProvider>
        </TransportProvider>
    );
}
```

### Inspector data {#inspector-data}

Blocks such as DenseTable and CardGrid call `useInspector()` to open the inspector for a selected row. The open-source engine exports the context but no provider: a host that renders its own inspector fills `InspectorContext` with an `InspectorResponse`. Colour the status badge with a `tone` and weight it with `badgeEmphasis`, the same vocabulary as navigation badges, and draw it with `InspectorStatusBadge` so it matches every other tone-coloured badge:

```tsx
import { InspectorStatusBadge, type InspectorResponse } from '@middag-io/react';

const data: InspectorResponse = {
    title: 'Payments connector',
    badge: 'Failing',
    tone: 'danger',          // Tone: unknown or missing renders as neutral
    badgeEmphasis: 'strong', // Emphasis: 'subtle' (default) | 'strong'
    sections: [],
};

<InspectorStatusBadge data={data} />;
```

## Theme Detection

For custom hosts, MIDDAG falls back to OS `prefers-color-scheme` when no host-specific detection is available. You can also set the theme explicitly:

```ts
import { setAppearance } from '@middag-io/react';

// Force dark mode
setAppearance('dark');

// Or let the OS decide
setAppearance('system');
```
