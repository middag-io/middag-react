/**
 * What the developer writes shows: the title and the subtitle of a block, in
 * every layout, and the subtitle of the page in the common shell.
 */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { EmptyStateBlock } from "@/base/blocks/EmptyStateBlock";
import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { MarkdownPanelBlock } from "@/base/blocks/MarkdownPanelBlock";
import { MetricCardBlock } from "@/base/blocks/MetricCardBlock";
import { TabsBlock } from "@/base/blocks/TabsBlock";
import { DashboardLayout } from "@/base/layout/DashboardLayout";
import { SidebarLayout } from "@/base/layout/SidebarLayout";
import { StackLayout } from "@/base/layout/StackLayout";
import { WizardLayout } from "@/base/layout/WizardLayout";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { BasicShell } from "@/base/shell/BasicShell";
import { useHeadingLevel } from "@/base/utils/heading-level";
import type { BlockDescriptor, LayoutDescriptor } from "@/contracts/page-contract";
import { registerBlock, resolveBlock } from "@/engine/registries";
import { I18nProvider } from "@/i18n/I18nProvider";
import { blockTestId } from "@/lib/test-ids";

import { mockUsePage } from "../setup";

/** A block that draws no title of its own, with one heading inside. */
function Probe() {
  const Heading = `h${useHeadingLevel()}` as const;
  return <Heading>inside</Heading>;
}

registerBlock("probe", Probe);
registerBlock("field", () => <input aria-label="Note" />);
registerBlock("markdown_panel", MarkdownPanelBlock as never);
registerBlock("empty_state", EmptyStateBlock as never);
registerBlock("metric_card", MetricCardBlock as never);

function block(type: string, extra: Record<string, unknown> = {}, data: unknown = {}) {
  return { type, key: "one", data, ...extra } as unknown as BlockDescriptor;
}

const metric = (extra: Record<string, unknown>) =>
  block("metric_card", extra, { label: "Total users", value: 12 });

const renderBlock = (b: BlockDescriptor) => {
  const Block = resolveBlock(b.type)!;
  return <Block key={b.key} block={b} />;
};

const PLACES: [string, typeof StackLayout, string][] = [
  ["stack", StackLayout, "content"],
  ["sidebar", SidebarLayout, "main"],
  ["wizard", WizardLayout, "content"],
  ["dashboard", DashboardLayout, "content"],
  ["dashboard header", DashboardLayout, "header"],
  ["dashboard aside", DashboardLayout, "aside"],
  ["dashboard metrics", DashboardLayout, "metrics"],
];

function draw([, Layout, region]: [string, typeof StackLayout, string], one: BlockDescriptor) {
  const layout = { template: "x", regions: { [region]: [one] } } as unknown as LayoutDescriptor;
  return render(
    <I18nProvider>
      <h1>Page</h1>
      <Layout layout={layout} renderBlock={renderBlock} />
    </I18nProvider>,
  );
}

const outline = () =>
  screen
    .getAllByRole("heading")
    .map((h) => `${h.getAttribute("aria-level") ?? h.tagName.slice(1)} ${h.textContent}`);

const follows = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => cleanup());

describe.each(PLACES)("a block in %s", (name, Layout, region) => {
  const place: [string, typeof StackLayout, string] = [name, Layout, region];

  it("shows the title, the subtitle under it and the block under both", () => {
    draw(place, block("probe", { title: "Classes", subtitle: "Only the open ones" }));

    const title = screen.getByRole("heading", { name: "Classes" });
    const subtitle = screen.getByText("Only the open ones");
    expect(follows(title, subtitle)).toBe(true);
    expect(follows(subtitle, screen.getByText("inside"))).toBe(true);
    expect(outline()).toEqual(["1 Page", "2 Classes", "3 inside"]);
  });

  it("shows only what came", () => {
    draw(place, block("probe", { title: "Classes" }));
    expect(outline()).toEqual(["1 Page", "2 Classes", "3 inside"]);
    expect(document.querySelector('[data-slot="card-description"]')).toBeNull();
    cleanup();

    draw(place, block("probe", { subtitle: "Only the open ones" }));
    expect(screen.getByText("Only the open ones")).toBeInTheDocument();
    // No title, so what is inside does not go one level down.
    expect(outline()).toEqual(["1 Page", "2 inside"]);
  });

  it("draws nothing more for an empty text", () => {
    const bare = draw(place, block("probe")).container.innerHTML;
    cleanup();
    const empty = draw(place, block("probe", { title: "", subtitle: "" })).container.innerHTML;
    expect(empty).toBe(bare);
  });

  it.each([
    ["markdown_panel", { content: "" }],
    ["empty_state", { description: "Nothing here" }],
  ])("does not repeat the title that %s draws", (type, data) => {
    draw(place, block(type, { title: "Classes", subtitle: "Only the open ones" }, data));

    expect(screen.getAllByText("Classes")).toHaveLength(1);
    expect(screen.getAllByText("Only the open ones")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Classes" }).getAttribute("aria-level") ?? "2").toBe(
      "2",
    );
  });

  it("shows the title of a number, and does not repeat the name of the number", () => {
    draw(place, metric({ title: "Enrolments", subtitle: "This month" }));
    expect(screen.getByRole("heading", { name: "Enrolments" })).toBeInTheDocument();
    expect(screen.getByText("This month")).toBeInTheDocument();
    expect(screen.getByText("Total users")).toBeInTheDocument();
    cleanup();

    draw(place, metric({ title: "Total users" }));
    expect(screen.getAllByText("Total users")).toHaveLength(1);
  });

  it("keeps the test id of the block around the title and the block", () => {
    // The metrics of a dashboard have never carried one.
    if (name === "dashboard metrics") return;
    draw(place, block("probe", { title: "Classes" }));
    const wrapper = within(screen.getByTestId(blockTestId("one")));
    expect(wrapper.getByText("Classes")).toBeInTheDocument();
    expect(wrapper.getByText("inside")).toBeInTheDocument();
  });
});

describe("a block in a modal", () => {
  it("shows its title and subtitle, one level under the dialog title", () => {
    render(
      <I18nProvider>
        <ContentDialog
          open
          onClose={() => {}}
          title="Guide"
          blocks={[block("probe", { title: "Classes", subtitle: "Only the open ones" })]}
        />
      </I18nProvider>,
    );

    expect(screen.getByText("Only the open ones")).toBeInTheDocument();
    expect(outline()).toEqual(["2 Guide", "3 Classes", "4 inside"]);
  });
});

describe("a block in a tab", () => {
  const inTab = (label: string, inner: BlockDescriptor) =>
    ({
      type: "tabs",
      key: "tabs",
      data: { tabs: [{ id: "a", label, blocks: [inner] }] },
    }) as never;

  const tabs = (label: string, inner: BlockDescriptor) => (
    <I18nProvider>
      <h1>Page</h1>
      <TabsBlock block={inTab(label, inner)} />
    </I18nProvider>
  );

  it("shows its title and subtitle, and what is inside goes one level down", () => {
    render(tabs("People", block("probe", { title: "Classes", subtitle: "Only the open ones" })));

    expect(outline()).toEqual(["1 Page", "2 Classes", "3 inside"]);
    expect(screen.getByText("Only the open ones")).toBeInTheDocument();
  });

  it.each(["Classes", " classes "])(
    "does not repeat the name of the tab as a title (%j), and keeps the subtitle",
    (title) => {
      render(tabs("Classes", block("probe", { title, subtitle: "Only the open ones" })));

      expect(outline()).toEqual(["1 Page", "2 inside"]);
      expect(screen.getAllByText(/classes/i)).toHaveLength(1);
      expect(screen.getByText("Only the open ones")).toBeInTheDocument();
    },
  );

  it("draws nothing more than before for a title equal to the name of the tab", () => {
    const bare = render(tabs("Classes", block("probe"))).container.innerHTML;
    cleanup();
    const same = render(tabs("Classes", block("probe", { title: "Classes" }))).container.innerHTML;

    // The ids of the tabs change from one render to the next.
    const noIds = (html: string) => html.replace(/radix-[^"]*/g, "id");
    expect(noIds(same)).toBe(noIds(bare));
  });

  it("does not repeat the title that a block draws", () => {
    render(tabs("People", block("empty_state", { title: "Classes" }, { description: "None" })));
    expect(screen.getAllByText("Classes")).toHaveLength(1);
  });

  it("keeps what was typed when a title arrives in a reload", () => {
    const typed = (extra: Record<string, unknown>) => tabs("People", block("field", extra));
    const { rerender } = render(typed({}));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "half written" } });

    rerender(typed({ title: "Classes" }));

    expect(screen.getByRole("heading", { name: "Classes" })).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("half written");
  });
});

describe("the heading of an edge to edge block", () => {
  it.each([
    [true, "px-6", ""],
    [false, "", "px-6"],
  ])("keeps the side margin of the title (full bleed: %s)", (fullBleed, onHeading, onBlock) => {
    draw(PLACES[0]!, block("probe", { title: "Classes", meta: { fullBleed } }));

    const heading = document.querySelector('[data-slot="block-heading"]')!;
    const wrapper = screen.getByTestId(blockTestId("one"));
    expect(heading.classList.contains("px-6")).toBe(onHeading === "px-6");
    expect(wrapper.classList.contains("px-6")).toBe(onBlock === "px-6");
  });
});

describe("the subtitle of the page", () => {
  function shell(page: Record<string, unknown>) {
    mockUsePage.mockReturnValue({
      props: {
        theme: { appearance: "light", strings: {} },
        flash: {},
        locale: "en",
        version: "0.0.0-test",
        scope: {},
        navigation: { tree: [], activeKey: "", footer: [] },
        contract: { page: { key: "p", title: "Classes", breadcrumbs: [], ...page } },
      },
      url: "/classes",
    });
    return render(
      <I18nProvider>
        <BasicShell>
          <div>content</div>
        </BasicShell>
      </I18nProvider>,
    ).container;
  }

  it("shows in the common shell", () => {
    shell({ subtitle: "Second term" });
    expect(screen.getByText("Second term")).toBeInTheDocument();
  });

  it("changes nothing when there is none", () => {
    const bare = shell({}).querySelector("header")!.innerHTML;
    cleanup();
    const empty = shell({ subtitle: "" }).querySelector("header")!.innerHTML;
    expect(empty.replace(/id="[^"]*"/g, "")).toBe(bare.replace(/id="[^"]*"/g, ""));
    expect(document.querySelector('[data-slot="page-subtitle"]')).toBeNull();
  });
});

describe("what a title does not change", () => {
  const form = (extra: Record<string, unknown>) =>
    block("form_panel", extra, {
      schema: [{ kind: "field", key: "name", component: "text", props: { label: "Name" } }],
      action: "/save",
      method: "post",
      values: {},
      errors: {},
      meta: {},
    });

  it("keeps the name a screen reader hears for a form", () => {
    render(
      <I18nProvider>
        <FormPanelBlock block={form({ title: "Class data", subtitle: "For students" }) as never} />
      </I18nProvider>,
    );
    expect(screen.getByRole("form").getAttribute("aria-label")).toBe("Class data");
  });

  it.each([
    ["sidebar", SidebarLayout, "main"],
    ["dashboard", DashboardLayout, "content"],
  ] as const)("keeps the width of the side column (%s)", (_, Layout, main) => {
    const columns = (extra: Record<string, unknown>) => {
      const regions = { [main]: [block("probe", extra)], aside: [block("probe", extra)] };
      const { container } = drawRegions(Layout, regions);
      const grid = container.querySelector('[class*="grid-cols-["]')!.className;
      cleanup();
      return grid;
    };
    expect(columns({ title: "A very long title ".repeat(8), subtitle: "More" })).toBe(columns({}));
  });

  function drawRegions(Layout: typeof StackLayout, regions: Record<string, BlockDescriptor[]>) {
    return render(
      <I18nProvider>
        <Layout
          layout={{ template: "x", regions } as unknown as LayoutDescriptor}
          renderBlock={renderBlock}
        />
      </I18nProvider>,
    );
  }
});
