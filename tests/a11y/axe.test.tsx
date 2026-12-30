/**
 * Accessibility gate: axe-core over the shells, DataTable, FormField and Badge.
 *
 * No serious or critical violation is allowed. A few behaviors axe cannot see
 * (skip link order, focus-revealed row actions, describedby targets) are
 * asserted directly.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// Side-effect import first: registers the Inertia mocks before the components load.
import "../setup";
import "../lazy-fields";

import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import { DataTable } from "@/base/partials/DataTable";
import type { DataTableColumn, DataTableRowAction } from "@/base/partials/DataTable/types";
import { EmptyPlaceholder } from "@/base/partials/EmptyPlaceholder";
import { LoadingButton } from "@/base/partials/LoadingButton";
import { BasicShell, type BasicShellProps } from "@/base/shell/BasicShell";
import { ImmersiveShell } from "@/base/shell/ImmersiveShell";
import { I18nProvider } from "@/i18n/I18nProvider";
import { Badge } from "@/primitives/reui/badge";
import { Checkbox } from "@/primitives/reui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/primitives/reui/radio-group";
import { Switch } from "@/primitives/reui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

import { mockUsePage } from "../setup";
import { propsWithContract } from "../test-helpers";
import { blockingViolations } from "./axe-helpers";

afterEach(() => cleanup());

describe("BasicShell", () => {
  function renderShell(shellProps: Partial<BasicShellProps> = {}): void {
    // <html lang> and <title> belong to the host page that mounts the shell.
    document.documentElement.lang = "en";
    document.title = "Courses";
    mockUsePage.mockReturnValue({
      props: propsWithContract(
        {
          version: "2",
          shell: "basic",
          page: {
            key: "courses",
            title: "Courses",
            breadcrumbs: [{ label: "Home", href: "/" }, { label: "Courses" }],
            actions: [],
          },
          layout: { template: "stack", regions: {} },
        },
        {
          navigation: {
            tree: [
              { key: "home", label: "Home", href: "/" },
              {
                key: "admin",
                label: "Admin",
                children: [{ key: "courses", label: "Courses", href: "/courses" }],
              },
            ],
            footer: [],
            activeKey: "courses",
          },
        } as never,
      ),
      url: "/courses",
    });
    render(
      <I18nProvider>
        <BasicShell {...shellProps}>
          <p>Page body</p>
          <EmptyPlaceholder title="Nothing yet" />
        </BasicShell>
      </I18nProvider>,
    );
  }

  it("has no serious or critical axe violations", async () => {
    renderShell();
    await screen.findByText("Page body");

    expect(await blockingViolations(document)).toEqual([]);
  });

  it("starts with a skip link to the single main landmark", async () => {
    renderShell();
    await screen.findByText("Page body");

    const firstFocusable = document.querySelector<HTMLElement>(
      "a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])",
    );
    expect(firstFocusable?.textContent).toBe("Skip to main content");
    expect(firstFocusable?.getAttribute("href")).toBe("#middag-main-content");

    const mains = screen.getAllByRole("main");
    expect(mains).toHaveLength(1);
    expect(mains[0].id).toBe("middag-main-content");
    expect(mains[0].getAttribute("tabindex")).toBe("-1");
  });

  it("exposes the page title as the level-1 heading", async () => {
    renderShell();

    const title = await screen.findByRole("heading", { level: 1, name: "Courses" });
    expect(title.tagName).toBe("H1");
    // The headings of the content start one level below it.
    expect(screen.getByRole("heading", { level: 2, name: "Nothing yet" })).toBeDefined();
  });

  it("renders the title as an h2 or a plain div when titleAs says so", async () => {
    renderShell({ titleAs: "h2" });
    const h2 = await screen.findByRole("heading", { level: 2, name: "Courses" });
    expect(h2.tagName).toBe("H2");
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Nothing yet" })).toBeDefined();
    cleanup();

    renderShell({ titleAs: "div" });
    const title = document.querySelector('[data-slot="page-title"]');
    expect(title?.tagName).toBe("DIV");
    expect(screen.queryByRole("heading", { name: "Courses" })).toBeNull();
    expect(await blockingViolations(document)).toEqual([]);
  });

  it("omits the skip link when skipLink is false", async () => {
    renderShell({ skipLink: false });
    await screen.findByText("Page body");

    expect(document.querySelector('[data-slot="skip-link"]')).toBeNull();
    expect(screen.queryByRole("link", { name: "Skip to main content" })).toBeNull();
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });
});

describe("DataTable", () => {
  type Row = { id: string; name: string; status: string };
  const columns: DataTableColumn<Row>[] = [
    { key: "name", label: "Name", sortable: true },
    { key: "status", label: "Status", type: "status" } as DataTableColumn<Row>,
  ];
  const rows: Row[] = [
    { id: "1", name: "Alice", status: "active" },
    { id: "2", name: "Bob", status: "pending" },
  ];
  const rowActions: DataTableRowAction<Row>[] = [
    { id: "edit", label: "Edit", icon: "edit", onAction: vi.fn() },
  ];

  function renderTable(): void {
    render(
      <I18nProvider>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} rowActions={rowActions} />
      </I18nProvider>,
    );
  }

  it("has no serious or critical axe violations", async () => {
    renderTable();
    await screen.findByText("Alice");

    expect(await blockingViolations(document.body)).toEqual([]);
  });

  it("is a plain table, not a grid without grid keyboard support", async () => {
    renderTable();
    await screen.findByText("Alice");

    expect(screen.queryByRole("grid")).toBeNull();
    expect(screen.getByRole("table")).toBeDefined();
  });

  it("reveals row actions when keyboard focus enters the row", async () => {
    renderTable();
    const [edit] = await screen.findAllByRole("button", { name: "Edit" });

    const wrapper = edit.closest("div.opacity-0");
    expect(wrapper?.className).toContain("focus-within:opacity-100");
    expect(wrapper?.className).toContain("group-focus-within/row:opacity-100");
  });
});

describe("FormField", () => {
  const fields: FieldDescriptor[] = [
    { key: "section", component: "header", props: { label: "Profile" } },
    {
      key: "name",
      component: "text",
      props: { label: "Name", helpText: "As shown on the certificate", required: true },
    },
    { key: "email", component: "email", props: { label: "Email" } },
    {
      key: "role",
      component: "select",
      props: {
        label: "Role",
        options: [
          { value: "student", label: "Student" },
          { value: "teacher", label: "Teacher" },
        ],
      },
    },
    { key: "notify", component: "checkbox", props: { label: "Notify me" } },
    { key: "bio", component: "textarea", props: { label: "Bio", helpText: "Optional" } },
    { key: "about", component: "richtext", props: { label: "About", helpText: "Shown publicly" } },
    { key: "starts", component: "time", props: { label: "Starts at" } },
    {
      key: "country",
      component: "autocomplete",
      props: {
        label: "Country",
        options: [
          { value: "br", label: "Brazil" },
          { value: "pt", label: "Portugal" },
        ],
      },
    },
    { key: "length", component: "duration", props: { label: "Length" } },
  ] as FieldDescriptor[];

  function initialValue(component: string): unknown {
    if (component === "checkbox") return false;
    if (component === "duration") return null;
    return "";
  }

  function renderForm(errors: Record<string, string> = {}, headingLevel?: 2 | 3): void {
    render(
      <I18nProvider>
        <form aria-label="Profile">
          {fields.map((field) => (
            <FormField
              key={field.key}
              field={field}
              value={initialValue(field.component)}
              onChange={vi.fn()}
              error={errors[field.key]}
              headingLevel={headingLevel}
            />
          ))}
        </form>
      </I18nProvider>,
    );
  }

  it(
    "has no serious or critical axe violations, with and without errors",
    { timeout: 15000 },
    async () => {
      renderForm();
      await screen.findByRole("textbox", { name: "About" }, { timeout: 5000 });
      expect(await blockingViolations(document.body)).toEqual([]);
      cleanup();

      renderForm({
        name: "Name is required",
        email: "Invalid email",
        about: "Too short",
        starts: "Enter a time as HH:mm.",
        country: "Pick a country",
        length: "Must be at least 0",
      });
      await screen.findByRole("textbox", { name: "About" }, { timeout: 5000 });
      expect(await blockingViolations(document.body)).toEqual([]);
    },
  );

  it("points aria-describedby only at elements that are rendered", () => {
    renderForm({ email: "Invalid email" });

    const described = Array.from(document.querySelectorAll("[aria-describedby]"));
    expect(described.length).toBeGreaterThan(0);
    for (const element of described) {
      for (const id of element.getAttribute("aria-describedby")!.split(/\s+/)) {
        expect(document.getElementById(id), `#${id}`).not.toBeNull();
      }
    }
    // The email input (no help text) references its error and nothing else.
    expect(screen.getByLabelText("Email").getAttribute("aria-describedby")).toMatch(/-error$/);
  });

  it(
    "announces required fields by name, whatever the field role, with the asterisk hidden",
    { timeout: 15000 },
    async () => {
      const options = [
        { value: "a", label: "A" },
        { value: "b", label: "B" },
      ];
      const required: FieldDescriptor[] = [
        { key: "title", component: "text", props: { label: "Title", required: true } },
        { key: "start", component: "date", props: { label: "Start", required: true } },
        {
          key: "tags",
          component: "multiselect",
          props: { label: "Tags", required: true, options },
        },
        { key: "kind", component: "radio", props: { label: "Kind", required: true, options } },
        { key: "score", component: "rating", props: { label: "Score", required: true } },
        { key: "level", component: "slider", props: { label: "Level", required: true } },
        { key: "period", component: "date_range", props: { label: "Period", required: true } },
        { key: "body", component: "richtext", props: { label: "Body", required: true } },
        { key: "at", component: "time", props: { label: "At", required: true } },
        {
          key: "pick",
          component: "autocomplete",
          props: { label: "Pick", required: true, options },
        },
        { key: "span", component: "duration", props: { label: "Span", required: true } },
      ] as FieldDescriptor[];
      render(
        <I18nProvider>
          {required.map((field) => (
            <FormField
              key={field.key}
              field={field}
              value={field.component === "multiselect" ? [] : null}
              onChange={vi.fn()}
            />
          ))}
        </I18nProvider>,
      );
      const name = (label: string) => new RegExp(`^${label}\\s*\\(required\\)$`);

      expect(screen.getByRole("textbox", { name: name("Title") })).toBeDefined();
      expect(
        await screen.findByRole("button", { name: name("Start") }, { timeout: 5000 }),
      ).toBeDefined();
      expect(screen.getByRole("group", { name: name("Tags") })).toBeDefined();
      expect(screen.getByRole("radiogroup", { name: name("Kind") })).toBeDefined();
      expect(screen.getByRole("radiogroup", { name: name("Score") })).toBeDefined();
      expect(screen.getByRole("group", { name: name("Level") })).toBeDefined();
      expect(
        await screen.findByRole("group", { name: name("Period") }, { timeout: 5000 }),
      ).toBeDefined();
      expect(
        await screen.findByRole("textbox", { name: name("Body") }, { timeout: 5000 }),
      ).toBeDefined();
      // A time input has no ARIA role; its label carries the required hint.
      const at = screen.getByLabelText(/^At\b/);
      expect(at.getAttribute("aria-required")).toBe("true");
      expect(document.querySelector(`label[for="${at.id}"]`)?.textContent).toMatch(/\(required\)/);
      expect(screen.getByRole("combobox", { name: name("Pick") })).toBeDefined();
      expect(screen.getByRole("group", { name: name("Span") })).toBeDefined();
      expect(screen.getByRole("spinbutton", { name: name("Span") })).toBeDefined();
      // The visual asterisk stays and is hidden from assistive tech.
      for (const star of screen.getAllByText("*")) {
        expect(star.getAttribute("aria-hidden")).toBe("true");
      }
      for (const key of [
        "title",
        "start",
        "tags",
        "kind",
        "score",
        "level",
        "period",
        "body",
        "at",
        "pick",
        "span",
      ]) {
        const wrapper = screen.getByTestId(`field-${key}`);
        expect(await blockingViolations(wrapper), key).toEqual([]);
      }
    },
  );

  it("renders the header at the level of its position, or at the requested one", () => {
    renderForm();
    expect(screen.getByRole("heading", { level: 2, name: "Profile" })).toBeDefined();
    cleanup();

    renderForm({}, 3);
    expect(screen.getByRole("heading", { level: 3, name: "Profile" })).toBeDefined();
  });
});

describe("FormField primitives", () => {
  function renderField(field: FieldDescriptor, value: unknown, error?: string): void {
    render(
      <I18nProvider>
        <FormField field={field} value={value} onChange={vi.fn()} error={error} />
      </I18nProvider>,
    );
  }

  const options = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
  ];

  it("names every slider thumb by the field label", async () => {
    for (const error of [undefined, "Too high"]) {
      renderField(
        {
          key: "level",
          component: "slider",
          props: { label: "Level", helpText: "From 0 to 100", required: true },
        } as FieldDescriptor,
        40,
        error,
      );
      const thumb = screen.getByRole("slider", { name: /^Level\b/ });
      expect(thumb.getAttribute("aria-describedby")).toBeTruthy();
      expect(thumb.getAttribute("aria-invalid")).toBe(error ? "true" : null);
      // The root has no role: no ARIA state belongs on it.
      const root = document.querySelector('[data-slot="slider"]');
      expect(root?.hasAttribute("aria-required")).toBe(false);
      expect(root?.hasAttribute("aria-invalid")).toBe(false);
      expect(await blockingViolations(document.body)).toEqual([]);
      cleanup();
    }

    renderField(
      {
        key: "range",
        component: "slider",
        props: { label: "Range", multiple: true },
      } as FieldDescriptor,
      [10, 90],
    );
    expect(screen.getByRole("slider", { name: "Range minimum" })).toBeDefined();
    expect(screen.getByRole("slider", { name: "Range maximum" })).toBeDefined();
    expect(await blockingViolations(document.body)).toEqual([]);
  });

  it("names the date-range input and its icon buttons", { timeout: 15000 }, async () => {
    renderField(
      {
        key: "period",
        component: "date_range",
        props: { label: "Period", helpText: "Pick a range", required: true },
      } as FieldDescriptor,
      { period: "day", startDate: new Date(2020, 0, 10), endDate: new Date(2020, 0, 20) },
      "Pick a valid period",
    );
    const input = await screen.findByRole("textbox", { name: /^Period\b/ }, { timeout: 5000 });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(screen.getByRole("button", { name: "Previous month" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Next month" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Clear dates" })).toBeDefined();
    for (const button of screen.getAllByRole("button")) {
      expect(button.textContent?.trim() || button.getAttribute("aria-label")).toBeTruthy();
    }
    expect(await blockingViolations(document.body)).toEqual([]);
  });

  it("has no serious or critical axe violations in the multiselect", async () => {
    renderField(
      {
        key: "tags",
        component: "multiselect",
        props: { label: "Tags", helpText: "Pick any", required: true, options },
      } as FieldDescriptor,
      ["a"],
      "Pick at least two",
    );
    expect(screen.getByRole("group", { name: /^Tags\b/ })).toBeDefined();
    expect(await blockingViolations(document.body)).toEqual([]);
  });

  it(
    "has no serious or critical axe violations in the date field",
    { timeout: 15000 },
    async () => {
      renderField(
        {
          key: "start",
          component: "date",
          props: { label: "Start", helpText: "First day", required: true },
        } as FieldDescriptor,
        "2020-01-10",
        "Pick a date",
      );
      await screen.findByRole("button", { name: /^Start\b/ }, { timeout: 5000 });
      expect(await blockingViolations(document.body)).toEqual([]);
    },
  );
});

describe("ImmersiveShell", () => {
  it("has no serious or critical axe violations", async () => {
    document.documentElement.lang = "en";
    document.title = "Setup wizard";
    mockUsePage.mockReturnValue({
      props: propsWithContract(
        {
          version: "2",
          shell: "immersive",
          page: { key: "wizard", title: "Setup wizard", breadcrumbs: [], actions: [] },
          layout: { template: "stack", regions: {} },
        },
        {} as never,
      ),
      url: "/wizard",
    });
    render(
      <I18nProvider>
        <ImmersiveShell>
          <p>Wizard body</p>
        </ImmersiveShell>
      </I18nProvider>,
    );
    await screen.findByText("Wizard body");

    expect(screen.getByRole("heading", { name: "Setup wizard" })).toBeDefined();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(await blockingViolations(document)).toEqual([]);
  });
});

describe("Badge", () => {
  const variants = [
    "default",
    "outline",
    "secondary",
    "info",
    "success",
    "warning",
    "destructive",
    "invert",
    "primary-light",
    "warning-light",
    "success-light",
    "info-light",
    "destructive-light",
    "invert-light",
    "primary-outline",
    "warning-outline",
    "success-outline",
    "info-outline",
    "destructive-outline",
    "invert-outline",
  ] as const;

  it("has no serious or critical axe violations in any variant", async () => {
    render(
      <div>
        {variants.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </div>,
    );

    expect(await blockingViolations(document.body)).toEqual([]);
  });

  it("never hard-codes white text on a status fill", () => {
    render(
      <div>
        {variants.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </div>,
    );

    for (const variant of variants) {
      expect(screen.getByText(variant).className, variant).not.toContain("text-white");
    }
  });
});

describe("Component decisions (middag-react#207)", () => {
  it("has no serious or critical axe violations in the new states", async () => {
    render(
      <TooltipProvider delayDuration={0}>
        <main>
          <LoadingButton loading>Save</LoadingButton>
          <LoadingButton variant="ghost" size="icon" loading aria-label="Refresh">
            <span aria-hidden="true">↻</span>
          </LoadingButton>
          <Switch data-icons="" aria-label="On" defaultChecked />
          <Switch data-icons="" aria-label="Off" size="sm" />
          <Checkbox aria-label="Archived" />
          <RadioGroup aria-label="Audience" defaultValue="all">
            <RadioGroupItem value="all" aria-label="All" />
            <RadioGroupItem value="active" aria-label="Active only" />
          </RadioGroup>
          <Tooltip open>
            <TooltipTrigger>Info</TooltipTrigger>
            <TooltipContent data-width="wide">A longer explanation.</TooltipContent>
          </Tooltip>
        </main>
      </TooltipProvider>,
    );

    expect(await blockingViolations(document.body)).toEqual([]);
  });
});
