/**
 * Heading outline — the levels are computed from the position on the page, so a
 * page never skips a level and has one h1, whatever the blocks it is made of.
 */

import { cleanup, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { CardGridBlock } from "@/base/blocks/CardGridBlock";
import { DetailPanelBlock } from "@/base/blocks/DetailPanelBlock";
import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { MarkdownPanelBlock } from "@/base/blocks/MarkdownPanelBlock";
import { TabsBlock } from "@/base/blocks/TabsBlock";
import { DashboardLayout } from "@/base/layout/DashboardLayout";
import { SidebarLayout } from "@/base/layout/SidebarLayout";
import { StackLayout } from "@/base/layout/StackLayout";
import { WizardLayout } from "@/base/layout/WizardLayout";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { DetailSection } from "@/base/partials/DetailSection";
import { EmptyPlaceholder } from "@/base/partials/EmptyPlaceholder";
import { FormSection } from "@/base/partials/FormSection";
import { MarkdownContent } from "@/base/partials/MarkdownContent";
import { QuickRecordSheet } from "@/base/partials/QuickRecordSheet";
import { StepIndicator } from "@/base/partials/StepIndicator";
import { InspectorPanel } from "@/base/shell/partials/InspectorPanel";
import {
  deeperHeadingLevel,
  HeadingLevelProvider,
  type HeadingLevel,
} from "@/base/utils/heading-level";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { registerBlock } from "@/engine/registries";
import { I18nProvider } from "@/i18n/I18nProvider";

registerBlock("outline_detail", DetailPanelBlock as never);

/** Every heading on screen as "level name", in the order of the page. */
function outline(): string[] {
  return screen
    .getAllByRole("heading")
    .map(
      (h) => `${h.getAttribute("aria-level") ?? h.tagName.slice(1)} ${h.textContent?.trim() ?? ""}`,
    );
}

function block(type: string, title: string | undefined, data: unknown): BlockDescriptor {
  return { type, key: `${type}-${title}`, title, data } as unknown as BlockDescriptor;
}

const detail = block("detail_panel", undefined, {
  sections: [{ id: "who", title: "Who", fields: [] }],
});

const form = block("form_panel", undefined, {
  schema: [
    { kind: "header", label: "General" },
    {
      kind: "section",
      id: "address",
      label: "Address",
      children: [
        { kind: "header", label: "Street" },
        { kind: "field", key: "home", component: "header", props: { label: "Home" } },
      ],
    },
    { kind: "header", label: "Other" },
  ],
  action: "/save",
  method: "post",
  values: {},
  errors: {},
  meta: {},
});

describe("heading outline", () => {
  afterEach(() => cleanup());

  it("puts a block title under the page title, and what is inside under it, in every layout", async () => {
    const layouts = [
      ["stack", StackLayout, "content"],
      ["sidebar", SidebarLayout, "main"],
      ["wizard", WizardLayout, "content"],
      ["dashboard", DashboardLayout, "content"],
    ] as const;
    for (const [name, Layout, region] of layouts) {
      const { container } = render(
        <I18nProvider>
          <h1>Page</h1>
          <Layout
            layout={
              { template: name, regions: { [region]: [{ ...detail, title: "Person" }] } } as never
            }
            renderBlock={(b) => <DetailPanelBlock key={b.key} block={b as never} />}
          />
        </I18nProvider>,
      );
      expect(outline(), name).toEqual(["1 Page", "2 Person", "3 Who"]);
      const { violations } = await axe.run(container, {
        runOnly: { type: "rule", values: ["heading-order", "empty-heading"] },
      });
      expect(violations, name).toEqual([]);
      cleanup();
    }
  });

  it("puts the title of a block in a tab under the title of the tabs, or of the page", async () => {
    const data = {
      tabs: [{ id: "a", label: "People", blocks: [{ ...detail, type: "outline_detail" }] }],
    };
    data.tabs[0]!.blocks[0] = { ...data.tabs[0]!.blocks[0]!, title: "Person" };

    for (const [title, expected] of [
      [undefined, ["1 Page", "2 Person", "3 Who"]],
      ["Records", ["1 Page", "2 Records", "3 Person", "4 Who"]],
    ] as const) {
      const { container } = render(
        <I18nProvider>
          <h1>Page</h1>
          <StackLayout
            layout={
              {
                template: "stack",
                regions: { content: [{ type: "tabs", key: "tabs", title, data }] },
              } as never
            }
            renderBlock={(b) => <TabsBlock key={b.key} block={b as never} />}
          />
        </I18nProvider>,
      );
      expect(outline()).toEqual(expected);
      const { violations } = await axe.run(container, {
        runOnly: { type: "rule", values: ["heading-order", "empty-heading"] },
      });
      expect(violations).toEqual([]);
      cleanup();
    }
  });

  it("goes one level deeper inside the title of a card", () => {
    render(
      <I18nProvider>
        <h1>Page</h1>
        <DashboardLayout
          layout={
            {
              template: "dashboard",
              regions: { content: [{ ...detail, title: "Person" }], aside: [detail] },
            } as never
          }
          renderBlock={(b) => <DetailPanelBlock key={b.key} block={b as never} />}
        />
      </I18nProvider>,
    );
    expect(outline()).toEqual(["1 Page", "2 Person", "3 Who", "2 Who"]);
  });

  it("puts what is inside a form section under the title of the section", () => {
    render(
      <I18nProvider>
        <FormPanelBlock block={form as never} />
      </I18nProvider>,
    );
    expect(outline()).toEqual(["2 General", "2 Address", "3 Street", "3 Home", "2 Other"]);
    // The title of the section is a heading that holds the button.
    expect(screen.getByRole("heading", { name: "Address" })).toContainElement(
      screen.getByRole("button", { name: "Address" }),
    );
  });

  it("moves the whole form when the consumer asks for a level", () => {
    render(
      <I18nProvider>
        <FormPanelBlock block={form as never} headingLevel={4} />
      </I18nProvider>,
    );
    expect(outline()).toEqual(["4 General", "4 Address", "5 Street", "5 Home", "4 Other"]);
    cleanup();

    const empty = { ...form, data: { ...(form.data as object), schema: [] } };
    render(
      <I18nProvider>
        <FormPanelBlock block={empty as never} headingLevel={4} />
      </I18nProvider>,
    );
    expect(outline()[0]).toMatch(/^4 /);
  });

  it("starts again under the title of a dialog or of a side panel", () => {
    render(
      <I18nProvider>
        <HeadingLevelProvider level={5}>
          <ContentDialog
            open
            onClose={vi.fn()}
            title="Guide"
            blocks={[{ ...detail, type: "outline_detail" }] as never}
          />
        </HeadingLevelProvider>
      </I18nProvider>,
    );
    expect(outline()).toEqual(["2 Guide", "3 Who"]);
    cleanup();

    render(
      <I18nProvider>
        <HeadingLevelProvider level={5}>
          <QuickRecordSheet open onOpenChange={vi.fn()} title="New">
            <DetailPanelBlock block={detail as never} />
          </QuickRecordSheet>
        </HeadingLevelProvider>
      </I18nProvider>,
    );
    expect(outline()).toEqual(["2 New", "3 Who"]);
    cleanup();

    render(
      <I18nProvider>
        <HeadingLevelProvider level={5}>
          <InspectorPanel open onClose={vi.fn()} title="Ana">
            <DetailPanelBlock block={detail as never} />
          </InspectorPanel>
        </HeadingLevelProvider>
      </I18nProvider>,
    );
    expect(outline()).toEqual(["2 Ana", "3 Who"]);
  });

  it("gives a level to the titles that had none", () => {
    render(
      <I18nProvider>
        <DetailSection sections={[{ id: "a", title: "Account", fields: [] }]} />
        <EmptyPlaceholder title="Nothing yet" />
        <EmptyPlaceholder title="Chosen" headingLevel={6} />
        <FormSection id="s" title="Section" headingLevel={3}>
          <EmptyPlaceholder title="Inside" />
        </FormSection>
      </I18nProvider>,
    );
    expect(outline()).toEqual(["2 Account", "2 Nothing yet", "6 Chosen", "3 Section", "4 Inside"]);
  });

  it("puts the text of a markdown card under the title of the card", async () => {
    render(
      <I18nProvider>
        <MarkdownPanelBlock
          block={block("markdown_panel", "Notes", { content: "# Release" }) as never}
        />
      </I18nProvider>,
    );
    await screen.findByRole("heading", { name: "Release" });
    expect(outline()).toEqual(["2 Notes", "3 Release"]);
  });

  it("gives a heading to the title of every variant of a grid card", () => {
    for (const variant of ["default", "store", "connector"]) {
      const grid = block("card_grid", undefined, {
        variant,
        columns: [],
        rows: [{ id: 1, fullname: "Acme" }],
      });
      render(
        <I18nProvider>
          <CardGridBlock block={grid as never} />
        </I18nProvider>,
      );
      expect(outline(), variant).toEqual(["2 Acme"]);
      cleanup();
    }
  });

  it("does not count the steps of a wizard as headings", () => {
    render(<StepIndicator steps={[{ label: "One", status: "active" }]} />);
    expect(screen.getByText("One")).toBeDefined();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("stops at level 6", () => {
    expect(deeperHeadingLevel(5)).toBe(6);
    expect(deeperHeadingLevel(6)).toBe(6);
  });
});

describe("MarkdownContent outline", () => {
  afterEach(() => cleanup());

  function markdown(content: string, headingLevel?: HeadingLevel): string[] {
    render(
      <I18nProvider>
        <MarkdownContent content={content} headingLevel={headingLevel} />
      </I18nProvider>,
    );
    return outline();
  }

  it("adds no second h1", () => {
    expect(markdown("# Title\n\n## Part\n\n### Detail\n\n## Other")).toEqual([
      "2 Title",
      "3 Part",
      "4 Detail",
      "3 Other",
    ]);
  });

  it("skips no level, even when the text does", () => {
    expect(markdown("### First\n\n###### Deep\n\n# Last")).toEqual(["2 First", "3 Deep", "2 Last"]);
  });

  it("starts at the level the consumer asks for, and stops at 6", () => {
    expect(markdown("# A\n\n## B\n\n### C", 5)).toEqual(["5 A", "6 B", "6 C"]);
  });

  it("cannot be given a level or a look by the text itself", () => {
    expect(markdown('<h1 data-depth="9">Raw</h1>\n\n# Title')).toEqual(["2 Title"]);
  });
});
