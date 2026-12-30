/**
 * Every label of the contract may be a key. This test sends a key in each one
 * that the schema has, draws the page, and looks for the translated text: a
 * new label of the schema fails here until something draws it.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import "../setup";
import "../lazy-fields";

import type { PageContract } from "@/contracts/page-contract";
import { ContractPage } from "@/engine/ContractPage";
import { registerDefaults } from "@/engine/register-defaults";
import { I18nProvider } from "@/i18n/I18nProvider";
import { i18n } from "@/i18n/instance";
import { TooltipProvider } from "@/primitives/reui/tooltip";

import { mockUsePage } from "../setup";
import { propsWithContract } from "../test-helpers";

const toasts = vi.hoisted(() => [] as unknown[]);
vi.mock("sonner", () => ({
  Toaster: () => null,
  toast: { info: (...said: unknown[]) => toasts.push(said) },
}));

/** Labels that no part of this client draws, and why. */
const NOT_DRAWN: Record<string, string> = {
  "PageContract.help.title": "the help of a page is of the Pro client",
  "PageContract.help.body": "the help of a page is of the Pro client",
  "PageProps.help.title": "the help of a page is of the Pro client",
  "PageProps.help.body": "the help of a page is of the Pro client",
  "FormStep.label": "the first-party client draws no form in steps",
  "FormStep.help": "the first-party client draws no form in steps",
  "BlockDescriptor.subtitle": "no block of this client has a line for it",
  "Column.label": "TableConfig, its only owner, is in no block",
  "FilterDefinition.label": "TableConfig, its only owner, is in no block",
  "FilterDefinition.options[].label": "TableConfig, its only owner, is in no block",
  "FilterDefinition.placeholder": "TableConfig, its only owner, is in no block",
};

type Node = Record<string, unknown> & { $ref?: string };

function isLabel(node: Node): boolean {
  const refs = [node, ...((node.oneOf ?? []) as Node[]), ...((node.anyOf ?? []) as Node[])];
  return refs.some((one) => /\/(Label|Translatable)$/.test(one.$ref ?? ""));
}

function labelsOf(node: Node, path: string): string[] {
  const inside = Object.entries((node.properties ?? {}) as Record<string, Node>).flatMap(
    ([key, value]) => (isLabel(value) ? [`${path}.${key}`] : labelsOf(value, `${path}.${key}`)),
  );
  const variants = [node.oneOf, node.anyOf, node.allOf]
    .flatMap((list) => (list ?? []) as Node[])
    .flatMap((one) => labelsOf(one, path));
  const items = node.items ? labelsOf(node.items as Node, `${path}[]`) : [];
  return [...new Set([...inside, ...variants, ...items])];
}

const schema = JSON.parse(
  readFileSync(join(__dirname, "../../packages/contracts/schema/page-props.json"), "utf8"),
) as { $defs: Record<string, Node> };
const LABELS = Object.entries(schema.$defs).flatMap(([name, node]) => labelsOf(node, name));

/** The label that the test sends, and what the person reads. */
const L = (key: string) => {
  if (!LABELS.includes(key)) throw new Error(`The schema has no label ${key}.`);
  return { key, domain: "labels", params: {} };
};
const read = (key: string) => `<${key}>`;

let blocks = 0;
const block = (type: string, data: unknown, more: object = {}) => ({
  type,
  key: `${type}_${++blocks}`,
  data,
  ...more,
});
const link = { kind: "link", href: "/a" };
const field = (key: string, component: string, more: object = {}) => ({
  kind: "field",
  key,
  component,
  props: { label: L("FieldPropsBase.label"), ...more },
});

const contract = {
  version: "2",
  shell: "product",
  page: {
    key: "labels",
    title: L("PageMeta.title"),
    subtitle: L("PageMeta.subtitle"),
    breadcrumbs: [{ label: L("Breadcrumb.label"), href: "/" }],
    actions: [
      {
        id: "ask",
        label: L("Action.label"),
        target: { kind: "request", endpoint: "/x", method: "post" },
        intent: "danger",
        confirmation: {
          title: L("Confirmation.title"),
          message: L("Confirmation.message"),
          confirmLabel: L("Confirmation.confirmLabel"),
          cancelLabel: L("Confirmation.cancelLabel"),
        },
      },
      {
        id: "modal",
        label: "Modal",
        target: { kind: "modal", title: L("ActionTarget.title"), blocks: [] },
        intent: "primary",
      },
    ],
  },
  notifications: [
    {
      id: "n",
      level: "info",
      title: L("Notification.title"),
      message: L("Notification.message"),
      dismissible: true,
    },
  ],
  layout: {
    template: "stack",
    regions: {
      content: [
        block("dense_table", {
          columns: [
            { key: "name", label: L("DenseTableColumnDef.label") },
            { key: "state", label: "State", variant: "rich_status" },
            { key: "links", label: "Links", variant: "link_group" },
            { key: "copies", label: "Copies", variant: "link_status" },
            { key: "note", label: "Note", variant: "annotated" },
            { key: "done", label: "Done", variant: "progress" },
          ],
          rows: [
            {
              id: 1,
              name: "Ana",
              state: { label: L("RichStatusValue.label"), tone: "success" },
              links: [{ label: L("LinkGroupItem.label"), icon: "link", href: "/a" }],
              copies: [{ label: L("LinkStatusItem.label"), href: "/a" }],
              note: { text: "t", badge: { label: L("AnnotatedValue.badge.label"), tone: "info" } },
              done: { value: 1, max: 2, label: L("ProgressValue.label") },
            },
          ],
          searchPlaceholder: L("DenseTableBlockData.searchPlaceholder"),
          rowActions: [
            {
              id: "row",
              label: L("ConditionalAction.label"),
              target: link,
              intent: "primary",
              variant: "button",
            },
          ],
          filters: {
            available: [
              {
                key: "kind",
                label: L("DenseTableFilterDef.label"),
                type: "multiselect",
                options: [{ value: "a", label: L("DenseTableFilterDef.options[].label") }],
              },
            ],
            applied: { kind: ["a"] },
          },
        }),
        block("dense_table", {
          columns: [{ key: "name", label: "Name" }],
          rows: [],
          emptyState: {
            title: L("EmptyStateDef.title"),
            description: L("EmptyStateDef.description"),
            cta: { label: L("EmptyStateDef.cta.label"), href: "/a" },
          },
        }),
        block("card_grid", {
          columns: [{ key: "state", label: L("CardGridColumnDef.label") }],
          rows: [{ id: 1, name: "Ana", state: "on" }],
        }),
        block("detail_panel", {
          sections: [
            {
              id: "s",
              title: L("DetailPanelSectionDef.title"),
              fields: [{ key: "f", label: L("DetailPanelFieldDef.label"), value: "v" }],
            },
          ],
        }),
        block("link_list", {
          items: [
            {
              label: L("LinkListItem.label"),
              description: L("LinkListItem.description"),
              href: "/a",
            },
          ],
        }),
        block("status_strip", {
          items: [
            {
              key: "k",
              label: L("StatusStripItem.label"),
              value: "1",
              tone: "info",
              tooltip: L("StatusStripItem.tooltip"),
            },
          ],
        }),
        block("metric_card", { value: 1, label: L("MetricCardBlockData.label"), href: "/a" }),
        block("chart", {
          chartType: "bar",
          categoryKey: "x",
          series: [{ key: "y", label: L("ChartSeries.label") }],
          data: [{ x: "a", y: 1 }],
          options: { showLegend: true },
        }),
        block("empty_state", {
          description: L("EmptyStateBlockData.description"),
          cta: { label: L("EmptyStateBlockData.cta.label"), href: "/a" },
          ctaSecondary: { label: L("EmptyStateBlockData.ctaSecondary.label"), href: "/a" },
        }),
        block("activity_timeline", {
          groups: [
            {
              label: L("ActivityTimelineBlockData.groups[].label"),
              entries: [
                { id: "e", actor: "Ana", action: "x", icon: "clock", tone: "info", timestamp: 1 },
              ],
            },
          ],
        }),
        block("action_grid", {
          items: [
            {
              id: "g",
              title: L("ActionGridItem.title"),
              description: L("ActionGridItem.description"),
              label: L("ActionGridItem.label"),
              icon: "link",
              target: link,
              intent: "primary",
            },
          ],
        }),
        block("tabs", { tabs: [{ id: "t", label: L("Tab.label"), blocks: [] }] }),
        block(
          "markdown_panel",
          { content: "x" },
          {
            title: L("BlockDescriptor.title"),
            subtitle: L("BlockDescriptor.subtitle"),
          },
        ),
        block("form_panel", {
          action: "/save",
          method: "post",
          schema: [
            { kind: "header", label: L("FormHeaderNode.label") },
            {
              kind: "section",
              id: "s",
              label: L("FormSectionNode.label"),
              children: [
                field("name", "text", {
                  placeholder: L("FieldPropsBase.placeholder"),
                  helpText: L("FieldPropsBase.helpText"),
                  validation: {
                    pattern: "[a-z]+",
                    patternMessage: L("FormFieldValidation.patternMessage"),
                  },
                }),
                field("kind", "radio", {
                  options: [{ value: "a", label: L("OptionFieldProps.options[].label") }],
                }),
                {
                  kind: "field",
                  key: "h",
                  component: "header",
                  props: { label: L("FormFieldNode.props.label") },
                },
              ],
            },
          ],
          values: { name: "A1", kind: "a" },
          errors: {},
          meta: {},
        }),
      ],
    },
  },
} as unknown as PageContract;

describe("the labels of the contract", () => {
  beforeAll(() => {
    registerDefaults();
    i18n.addResourceBundle(
      "en",
      "labels",
      Object.fromEntries(LABELS.map((key) => [key, read(key)])),
    );
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("knows the labels of the schema", () => {
    expect(LABELS.length).toBeGreaterThan(50);
    expect(Object.keys(NOT_DRAWN).filter((key) => !LABELS.includes(key))).toEqual([]);
  });

  it("draws the translated text of each one", async () => {
    const props = {
      ...propsWithContract(contract as unknown as Record<string, unknown>),
      navigation: {
        activeKey: "a",
        tree: [{ key: "a", label: L("NavigationNode.label"), href: "/a" }],
        footer: [],
      },
    };
    // A chart draws nothing without a size, and jsdom has none.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 600, 300),
    );
    mockUsePage.mockReturnValue({ props, url: "/", component: "Page" });
    let seen = "";
    // What is on the page, in its texts and in what a screen reader says.
    const look = () => {
      const nodes = [...document.body.querySelectorAll("*")];
      const said = nodes.flatMap((node) =>
        ["aria-label", "title", "placeholder"].map((name) => node.getAttribute(name) ?? ""),
      );
      seen += [document.body.textContent, ...said].join("\n");
    };

    await act(async () => {
      render(
        <I18nProvider>
          <TooltipProvider>
            <ContractPage contract={contract} />
          </TooltipProvider>
        </I18nProvider>,
      );
    });
    await screen.findByText(read("MetricCardBlockData.label"));
    await screen.findByText(read("FormHeaderNode.label"));
    look();

    fireEvent.click(screen.getByRole("button", { name: read("Action.label") }));
    look();
    fireEvent.click(screen.getByText(read("Confirmation.cancelLabel")));
    fireEvent.click(screen.getByRole("button", { name: "Modal" }));
    look();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    fireEvent.focus(screen.getByText(read("StatusStripItem.label")).closest("[data-state]")!);
    await screen.findAllByText(read("StatusStripItem.tooltip"));
    look();
    await act(async () => {
      fireEvent.submit(document.querySelector("form")!);
    });
    await screen.findByText(read("FormFieldValidation.patternMessage"));
    look();
    seen += JSON.stringify(toasts);

    // The page before the sign-in is the one that has a line for the subtitle.
    cleanup();
    render(
      <I18nProvider>
        <ContractPage
          contract={{ ...contract, shell: "auth", layout: { template: "stack", regions: {} } }}
        />
      </I18nProvider>,
    );
    look();

    expect(seen).not.toContain("[object Object]");
    expect(LABELS.filter((key) => !(key in NOT_DRAWN) && !seen.includes(read(key)))).toEqual([]);
    // The key on its own is what an untranslated label reads.
    const rest = LABELS.reduce((text, key) => text.replaceAll(read(key), ""), seen);
    expect(LABELS.filter((key) => rest.includes(key))).toEqual([]);
  });
});
