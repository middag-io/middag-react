# Forms Guide

The `FormPanelBlock` renders schema-driven forms from the page contract. The backend defines the form structure, field types, and validation — the frontend renders it automatically.

## Form Schema Structure {#form-schema-structure}

A form is described by `FormPanelBlockData`, which contains the submission endpoint, HTTP method, schema tree, current values, and errors:

```
FormPanelBlockData
├── action: "/api/endpoint"
├── method: "post" | "put" | "patch"
├── schema: FormSchemaNode[]
│   ├── FormSectionNode  { kind: 'section', id, label, children[] }
│   ├── FormGroupNode    { kind: 'group', id, columns, children[] }
│   ├── FormHeaderNode   { kind: 'header', label }
│   └── FormFieldNode    { kind: 'field', key, component, props }
├── values: { field_key: current_value }
├── errors: { field_key: "error message" }
└── meta: { submitLabel, cancelLabel, cancelHref, multiStep }
```

## Available Field Components {#available-field-components}

The `component` field on each `FormFieldNode` determines which input component renders:

| Component       | Value Type     | Description                                                                                                                 |
| --------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `text`          | string         | Single-line text input.                                                                                                     |
| `textarea`      | string         | Multi-line text area. Supports rows prop.                                                                                   |
| `richtext`      | string (HTML)  | Rich text editor: bold, italic, links and lists. Lazy-loaded (Lexical).                                                     |
| `email`         | string         | Email input with browser validation.                                                                                        |
| `password`      | string         | Password input with masked characters.                                                                                      |
| `url`           | string         | URL input with browser validation.                                                                                          |
| `int`           | number         | Integer input. Supports min, max, step.                                                                                     |
| `float`         | number         | Decimal number input. Supports min, max, step.                                                                              |
| `currency`      | number         | Locale-aware currency input. Props: currency, currencyLocale.                                                               |
| `select`        | string         | Dropdown select. Requires options array.                                                                                    |
| `multiselect`   | string[]       | Searchable multi-select with chips (>8 options) or checkboxes (<=8).                                                        |
| `radio`         | string         | Radio button group. Requires options array.                                                                                 |
| `checkbox`      | boolean        | Single checkbox toggle.                                                                                                     |
| `switch`        | boolean        | Toggle switch control.                                                                                                      |
| `date`          | string         | Calendar popover date picker (YYYY-MM-DD).                                                                                  |
| `datetime`      | string         | Calendar + time picker (YYYY-MM-DDTHH:mm).                                                                                  |
| `time`          | string         | Time of day, `HH:mm` (24-hour).                                                                                             |
| `phone`         | string         | International phone input (E.164). Country selector with flags.                                                             |
| `document`      | string         | Country-aware document input (30+ locales via validator.js).                                                                |
| `color`         | string         | Color picker + hex input.                                                                                                   |
| `slug`          | string         | URL-friendly slug with auto-generation.                                                                                     |
| `tags`          | string[]       | Chip-based tag input.                                                                                                       |
| `duration`      | number \| null | Number of whole seconds or null; unit select from `units`/`defaultUnit` when the host sends them, default seconds to weeks. |
| `file`          | File           | File upload. Supports accept and multiple props.                                                                            |
| `entity_picker` | string         | Searchable entity selection with avatar support.                                                                            |
| `autocomplete`  | string         | Type-ahead choice from static `options`; the value is the option `value`.                                                   |
| `rating`        | number         | Star rating input. Props: maxRating (default 5).                                                                            |
| `date_range`    | object         | Range selector with operators and presets; `startDate`/`endDate` as `YYYY-MM-DD`.                                           |
| `hidden`        | string         | Hidden field, not rendered visually.                                                                                        |
| `static`        | string         | Read-only display value (not editable).                                                                                     |
| `header`        | n/a            | Section header label inside a group. Its level is [computed from the position](./blocks.md#heading-levels).                 |

### Value formats {#value-formats}

The value each component reads and writes is fixed by the wire contract; see [Field value formats](https://docs.middag.dev/framework/reference/ui/wire-contract#field-value-formats) in the docs hub. In short: `richtext` is an HTML fragment limited to `p`, `br`, `strong`, `b`, `em`, `i`, `a[href]`, `ul`, `ol` and `li` (`''` when empty), `time` is `'HH:mm'`, `autocomplete` is the chosen option's `value`, and `duration` is whole seconds or `null`.

#### Dates and times {#dates-and-times}

The client sends dates in the input format of the framework (ISO 8601) and never turns a calendar date into an instant:

- **Calendar dates** go out as `YYYY-MM-DD`, the day the user picked: `date`, and `startDate`/`endDate` of `date_range` (its full value is listed below).
- **A date-time typed by the user** goes out without an offset, `YYYY-MM-DDTHH:mm` (`datetime`). The server reads it in the host time zone (in Moodle, the user's time zone), not the browser's.
- **A machine instant** (a timestamp the client produces itself, not one the user typed) always carries an offset or `Z`.

The value of `date_range` is an object; only the two dates are strings, every other key keeps the type of the selector (`DateSelectorValue`):

| Key          | Type                                                     | Meaning                                                                                          |
| ------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `period`     | `"day" \| "month" \| "quarter" \| "half-year" \| "year"` | Granularity of the selection.                                                                    |
| `operator`   | `"is" \| "before" \| "after" \| "between"`               | Filter operator.                                                                                 |
| `startDate`  | `string` (`YYYY-MM-DD`)                                  | `period: "day"`: the day picked, or the first day of a `between` range.                          |
| `endDate`    | `string` (`YYYY-MM-DD`)                                  | `period: "day"` with `between`: the last day of the range.                                       |
| `year`       | `number`                                                 | Other periods: the year picked (with `between`, the year of the first item).                     |
| `month`      | `number`                                                 | `period: "month"`: month index, 0 (January) to 11.                                               |
| `quarter`    | `number`                                                 | `period: "quarter"`: quarter index, 0 to 3.                                                      |
| `halfYear`   | `number`                                                 | `period: "half-year"`: half index, 0 or 1.                                                       |
| `rangeStart` | `{ year: number; value: number }`                        | Other periods with `between`: first item; `value` is the month, quarter or half index (0-based). |
| `rangeEnd`   | `{ year: number; value: number }`                        | Other periods with `between`: last item, same shape as `rangeStart`.                             |

Keys the selector has not set are left out. A parent that controls the field stores the emitted object as is, unchanged, and passes it back as `value`: the field compares it with what it emitted and does not emit the same selection again. A value the parent rebuilds or reformats (an instant or a `Date` in place of `YYYY-MM-DD`, for example) counts as a new value: the field reads it again and emits its own form.

**Convert stored instants on the server.** An instant as text (for example `2026-12-11T03:00:00.000Z`) is not a day, so the field shows none for it. Send `YYYY-MM-DD`, in the time zone in which the day was picked.

`Date.prototype.toISOString()` is never used for a value the user picked: in a browser west of Greenwich it moves midnight to the UTC day, and the day shifts whenever the browser and the host are in different time zones.

The client sanitises `richtext` HTML when it loads it and before it sends it, but the server must sanitise it again when it stores and displays it (`clean_text`/`format_text` in Moodle, `wp_kses_post` in WordPress): client output is never trusted.

### Common Field Props

| Prop           | Type                 | Default    | Description                                        |
| -------------- | -------------------- | ---------- | -------------------------------------------------- |
| `label`        | string               | (required) | Field label displayed above the input.             |
| `placeholder`  | string               |            | Placeholder text inside the input.                 |
| `helpText`     | string               |            | Help text displayed below the input.               |
| `required`     | boolean              | false      | Whether the field is required.                     |
| `disabled`     | boolean              | false      | Whether the field is disabled.                     |
| `options`      | `{ value, label }[]` |            | Options for select, multiselect, and radio fields. |
| `min`          | number               |            | Minimum value for number fields.                   |
| `max`          | number               |            | Maximum value for number fields.                   |
| `visibleWhen`  | FormCondition        |            | Show field only when condition is met.             |
| `hiddenWhen`   | FormCondition        |            | Hide field when condition is met.                  |
| `requiredWhen` | FormCondition        |            | Make field required when condition is met.         |
| `disabledWhen` | FormCondition        |            | Disable field when condition is met.               |

## Conditional Fields {#conditional-fields}

Fields can be shown, hidden, required, or disabled based on other field values using `FormCondition` objects:

```ts
{
    kind: 'field',
    key: 'notification_email',
    component: 'email',
    props: {
        label: 'Notification Email',
        visibleWhen: {
            field: 'email_notifications',
            operator: 'equals',
            value: 'true',
        },
    },
}
```

Available operators:

| Operator     | Description                                               |
| ------------ | --------------------------------------------------------- |
| `equals`     | Field value strictly equals the given value.              |
| `not_equals` | Field value does not equal the given value.               |
| `in`         | Field value is included in the given array of values.     |
| `not_in`     | Field value is not included in the given array of values. |

## Sections and Groups {#sections-and-groups}

Form schemas support structural nodes for organizing fields:

- **Sections** — collapsible containers with a label and optional `defaultCollapsed`.
- **Groups** — multi-column layouts (`columns: 1 | 2`).
- **Nesting** — Section > Group > Field.

```ts
{
    kind: 'section',
    id: 'contact',
    label: 'Contact Information',
    defaultCollapsed: false,
    children: [
        {
            kind: 'group',
            id: 'name-group',
            columns: 2,
            children: [
                { kind: 'field', key: 'first_name', component: 'text', props: { label: 'First Name', required: true } },
                { kind: 'field', key: 'last_name', component: 'text', props: { label: 'Last Name', required: true } },
            ],
        },
        { kind: 'field', key: 'email', component: 'email', props: { label: 'Email', required: true } },
    ],
}
```

## FormFieldNode Discriminated Union {#field-union}

`FormFieldNode` is a TypeScript discriminated union — narrow by `component` to access type-specific props:

```ts
if (field.component === "entity_picker") {
  field.props.autocompleteHref; // ✓ available
  field.props.entityAvatarField; // ✓ available
}
```

For the type of one kind of field, use `Extract`:

```ts
type DurationField = Extract<FormFieldNode, { component: "duration" }>;
type SelectField = Extract<FormFieldNode, { component: "select" | "radio" }>;
```

Some components share a branch of the union. Name all of them: `Extract` with only `"select"` gives `never`.

| Components of one branch                     | Props beyond the common ones |
| -------------------------------------------- | ---------------------------- |
| `text`, `email`, `url`, `password`, `color`  |                              |
| `int`, `float`                               | `min`, `max`, `step`         |
| `select`, `radio`                            | `options`                    |
| `checkbox`, `switch`                         |                              |
| `richtext`, `time`                           |                              |

Every other component has a branch of its own.

## Server Errors {#server-errors}

Validation errors returned by the backend are passed in the `errors` field of `FormPanelBlockData`. Each key maps to a field key:

```php
// Backend returns errors:
return back()->withErrors(['email' => 'Invalid email format']);
```

```ts
// Contract (received by frontend)
{
  errors: {
    email: "Invalid email format";
  }
}
```

::: tip Real-time feedback
Errors are displayed inline next to each field automatically. The form block matches error keys to field keys in the schema.
:::

## PHP Example {#php-example}

Full PHP example showing how to build a form contract from the backend:

```php
$form = [
    'type' => 'form_panel',
    'key' => 'settings-form',
    'data' => [
        'action' => '/api/settings',
        'method' => 'put',
        'schema' => [
            [
                'kind' => 'section',
                'id' => 'general',
                'label' => 'General Settings',
                'children' => [
                    [
                        'kind' => 'field',
                        'key' => 'site_name',
                        'component' => 'text',
                        'props' => [
                            'label' => 'Site Name',
                            'required' => true,
                        ],
                    ],
                    [
                        'kind' => 'field',
                        'key' => 'language',
                        'component' => 'select',
                        'props' => [
                            'label' => 'Language',
                            'options' => [
                                ['value' => 'en', 'label' => 'English'],
                                ['value' => 'pt_br', 'label' => 'Portuguese'],
                            ],
                        ],
                    ],
                ],
            ],
        ],
        'values' => $currentValues,
        'errors' => $request->errors() ?? [],
        'meta' => [
            'submitLabel' => 'Save Settings',
            'cancelHref' => '/dashboard',
            'validation' => 'both',  // 'client' | 'server' | 'both'
        ],
    ],
];
```

## Client-Side Validation {#client-side-validation}

The `FormPanelBlock` uses [react-hook-form](https://react-hook-form.com/) with [Zod](https://zod.dev/) for client-side validation. A Zod schema is generated **dynamically** from the `FormSchemaNode[]` tree:

- Field types produce appropriate validators (`email` → `.email()`, `int` → `.int()`, `url` → `.url()`)
- `required` fields get `.min(1)` for strings or non-nullable for numbers
- The `validation` prop adds custom rules (see below)
- Conditional fields are excluded from validation when hidden

### Validation Props {#validation-props}

Add a `validation` object to any field's props:

```php
[
    'kind' => 'field',
    'key' => 'username',
    'component' => 'text',
    'props' => [
        'label' => 'Username',
        'required' => true,
        'validation' => [
            'minLength' => 3,
            'maxLength' => 32,
            'pattern' => '^[a-z0-9_]+$',
            'patternMessage' => 'Only lowercase letters, numbers, and underscores',
        ],
    ],
]
```

The screen counts and reads a text as the server does:

- **A character is one code point.** An emoji of one code is one, also for `minLength` and `maxLength`.
- **A `pattern` is ECMAScript under the `v` flag,** with no delimiters, over the whole value. `\p{L}+` takes "João". Inside a class, `(`, `)`, `[`, `{`, `}`, `/`, `|` and a hyphen at the edge need a `\`.
- **The pattern of a `matches` condition has the same grammar,** and looks anywhere in the value.
- **A browser from before that flag** (Chrome 112, Firefox 116, Safari 17) lets the `pattern` of a field pass, and the server checks it. A condition is read there with the `u` flag.
- **The spaces at the ends count on the screen.** A server may take them out first, as `middag-io/framework` does, except in a password. So `" a "` passes a `minLength` of 3 on the screen, and the server refuses it.

### Validation Modes {#validation-modes}

Control validation behavior via `meta.validation`:

| Mode     | Client | Server  | Use Case                                                  |
| -------- | ------ | ------- | --------------------------------------------------------- |
| `both`   | Zod    | Inertia | Default — immediate feedback + authoritative server check |
| `client` | Zod    | —       | Preview or test forms                                     |
| `server` | —      | Inertia | Forms with complex server-only rules                      |

## Specialized Field Props {#specialized-field-props}

### Phone Field {#phone-field}

International phone input with country flag selector. Value is E.164 format.

| Prop             | Type    | Default | Description                                      |
| ---------------- | ------- | ------- | ------------------------------------------------ |
| `defaultCountry` | string  | `"BR"`  | ISO 3166-1 alpha-2 country code                  |
| `fixedCountry`   | boolean | false   | When true, locks to defaultCountry (no selector) |

```php
['component' => 'phone', 'props' => ['label' => 'Phone', 'defaultCountry' => 'US', 'fixedCountry' => true]]
```

### File Field {#file-field}

Drag-and-drop upload with previews. Props: `accept`, `multiple`, `maxFiles`, `maxSize`.

In edit mode the host sends the current file(s) in `values` as a `FileValue` (single) or
`FileValue[]` (`multiple`). Each entry is a bare URL string or an object:

| Key           | Type    | Required | Description                                       |
| ------------- | ------- | -------- | ------------------------------------------------- |
| `url`         | string  | yes      | Where the file is served.                         |
| `name`        | string  |          | Display name. Derived from `url` when absent.     |
| `size`        | integer |          | Size in bytes.                                    |
| `type`        | string  |          | MIME type.                                        |
| `id`          | string  |          | Stable file id.                                   |
| `uploadToken` | string  |          | Opaque reference to a pending upload (see below). |

`uploadToken` is issued by the host's upload endpoint and sent back with the form, unchanged,
so the host can find the pending upload again. It is not the file id (`id`): the library never
reads or interprets it, it only carries it. The host adapter owns the mapping to its own storage.
The object form rejects unknown keys (`additionalProperties: false`).

```json
{
  "url": "/f.pdf",
  "name": "a.pdf",
  "size": 2048,
  "type": "application/pdf",
  "id": "file-7",
  "uploadToken": "99"
}
```

### Document Field {#document-field}

Country-aware document validation using [validator.js](https://github.com/validatorjs/validator.js) `isTaxID` (30+ countries). The host sends a **locale** and an optional **scope** to restrict to person or company documents.

| Prop            | Type   | Default     | Description                                                                             |
| --------------- | ------ | ----------- | --------------------------------------------------------------------------------------- |
| `documentType`  | string | `"generic"` | validator.js locale (`"pt-BR"`, `"en-US"`, `"de-DE"`, etc.), `"generic"`, or custom key |
| `documentScope` | string | `"any"`     | `"person"` (individual), `"company"` (business), or `"any"` (both)                      |
| `documentMasks` | object |             | Custom format masks merged with built-in. `#` = digit placeholder.                      |

**Supported locales:** `pt-BR`, `en-US`, `en-GB`, `en-CA`, `en-IE`, `de-DE`, `de-AT`, `fr-FR`, `fr-BE`, `fr-LU`, `it-IT`, `es-ES`, `es-AR`, `pt-PT`, `nl-NL`, `pl-PL`, `sv-SE`, `dk-DK`, `fi-FI`, `hr-HR`, `hu-HU`, `ro-RO`, `bg-BG`, `cs-CZ`, `sk-SK`, `sl-SI`, `el-GR`, `el-CY`, `et-EE`, `lv-LV`, `lt-LT`, `mt-MT`, `uk-UA`.

```php
// Brazil — CPF only (person)
['component' => 'document', 'props' => [
    'label' => 'CPF',
    'documentType' => 'pt-BR',
    'documentScope' => 'person',
]]

// Brazil — CNPJ only (company)
['component' => 'document', 'props' => [
    'label' => 'CNPJ',
    'documentType' => 'pt-BR',
    'documentScope' => 'company',
]]

// Brazil — both CPF and CNPJ (default scope: "any")
['component' => 'document', 'props' => [
    'label' => 'CPF / CNPJ',
    'documentType' => 'pt-BR',
]]

// US — EIN only (company)
['component' => 'document', 'props' => [
    'label' => 'EIN',
    'documentType' => 'en-US',
    'documentScope' => 'company',
]]

// Custom country with host-defined mask
[
    'component' => 'document',
    'props' => [
        'label' => 'RUT',
        'documentType' => 'cl-CL',
        'documentMasks' => [
            'cl-CL' => ['pattern' => '##.###.###-#', 'maxLength' => 12],
        ],
    ],
]
```

Each scope gets its own mask and placeholder. Placeholders resolve via i18n key `middag.ui.form.document.{locale}.{scope}` — e.g., `pt-BR.person` = "CPF", `pt-BR.company` = "CNPJ", `pt-BR.any` = "CPF / CNPJ". Built-in scoped masks: `pt-BR`, `en-US`, `it-IT`, `fr-FR`, `es-AR`, `pl-PL`, `nl-NL`, `fi-FI`, `ro-RO`, `sv-SE`.

### Entity Picker {#entity-picker-field}

Searchable entity selection with avatar and subtitle support:

| Prop                   | Type   | Default | Description                                  |
| ---------------------- | ------ | ------- | -------------------------------------------- |
| `autocompleteHref`     | string |         | Async search URL. Receives `?q=search_term`. |
| `autocompleteMinChars` | number | 2       | Min chars before search triggers             |
| `entityAvatarField`    | string |         | Field name in response for avatar URL        |
| `entitySubtitleField`  | string |         | Field name in response for subtitle          |

**Static mode** (options prop): local filtering, no HTTP requests.
**Async mode** (autocompleteHref): debounced fetch, avatar + subtitle display.

```php
[
    'component' => 'entity_picker',
    'props' => [
        'label' => 'Instructor',
        'autocompleteHref' => '/api/users/search',
        'autocompleteMinChars' => 2,
        'entityAvatarField' => 'avatar_url',
        'entitySubtitleField' => 'department',
    ],
]
```

API response format: `{ items: [{ value, label, avatar_url, department }] }`

### Currency Field {#currency-field}

Locale-aware currency input with formatted display:

| Prop             | Type   | Default | Description                                     |
| ---------------- | ------ | ------- | ----------------------------------------------- |
| `currency`       | string | `"BRL"` | ISO 4217 currency code                          |
| `currencyLocale` | string |         | Override locale for formatting (e.g. `"en-US"`) |

### Multiselect Field {#multiselect-field}

Automatically switches between two modes:

- **≤8 options**: Checkbox list (simple, always visible)
- **>8 options**: Searchable combobox with selected items as removable badges
