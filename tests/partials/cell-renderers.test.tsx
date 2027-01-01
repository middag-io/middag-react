import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import {
  AnnotatedCell,
  BooleanCell,
  HtmlCell,
  LinkCell,
  LinkGroupCell,
  LinkStatusCell,
  ProgressCell,
  RichStatusCell,
  StatusCell,
  TimestampCell,
} from "@/base/partials/DataTable/cell-renderers";
import { registerDefaultIcons } from "@/base/utils/register-default-icons";
import { I18nProvider } from "@/i18n/I18nProvider";

registerDefaultIcons();

const column = { key: "progress" };

function renderCell(value: unknown) {
  return render(<ProgressCell value={value} row={{}} column={column} />);
}

describe("ProgressCell", () => {
  afterEach(() => cleanup());

  it("renders a bare number as a percentage out of 100", () => {
    renderCell(75);
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("75");
    expect(screen.getByText("75%")).toBeDefined();
  });

  it("computes the percentage from value/max for a structured value", () => {
    renderCell({ value: 3, max: 4 });
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("75");
    expect(screen.getByText("75%")).toBeDefined();
  });

  it("honors a custom label over the computed percentage", () => {
    renderCell({ value: 50, label: "halfway" });
    expect(screen.getByText("halfway")).toBeDefined();
    expect(screen.queryByText("50%")).toBeNull();
  });

  it("clamps values above the maximum to 100", () => {
    renderCell({ value: 150 });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
  });

  it("clamps negative values to 0", () => {
    renderCell({ value: -20 });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("0");
  });

  it("applies the semantic bar color from the tone", () => {
    const { container } = renderCell({ value: 40, tone: "success" });
    expect(container.querySelector(".bg-success")).not.toBeNull();
  });

  it("renders an em dash for null", () => {
    renderCell(null);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("—")).toBeDefined();
  });

  it("renders an em dash for non-numeric junk", () => {
    renderCell("not-a-number");
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("—")).toBeDefined();
  });

  it("renders an em dash for arrays (not coerced via Number)", () => {
    renderCell([75]);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("—")).toBeDefined();
  });

  it("treats max<=0 as 100 instead of dividing by zero", () => {
    renderCell({ value: 5, max: 0 });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("5");
  });
});

describe("TimestampCell", () => {
  afterEach(() => cleanup());

  // 2020-06-15T12:00:00Z in Unix seconds.
  const PAST_TS = Math.floor(Date.UTC(2020, 5, 15, 12, 0, 0) / 1000);

  function renderTs(value: unknown, timestampFormat?: string) {
    return render(
      <I18nProvider>
        <TimestampCell
          value={value}
          row={{}}
          column={{ key: "ts", timestampFormat: timestampFormat as never }}
        />
      </I18nProvider>,
    );
  }

  it("renders the ISO format when column.timestampFormat is 'iso'", () => {
    renderTs(PAST_TS, "iso");
    expect(screen.getByText("2020-06-15T12:00:00.000Z")).toBeDefined();
  });

  it("renders an absolute date when format is 'date'", () => {
    renderTs(PAST_TS, "date");
    // Locale "en" from the test usePage mock → medium date contains the year.
    expect(screen.getByText(/2020/)).toBeDefined();
  });

  it("defaults to the relative/hybrid scale for old timestamps", () => {
    renderTs(PAST_TS);
    expect(screen.getByText(/2020/)).toBeDefined();
  });

  it("renders an em dash for null", () => {
    renderTs(null);
    expect(screen.getByText("—")).toBeDefined();
  });
});

describe("StatusCell", () => {
  afterEach(() => cleanup());

  it("renders the status string as a pill", () => {
    render(<StatusCell value="active" row={{}} column={{ key: "status" }} />);
    expect(screen.getByText("active")).toBeDefined();
  });

  it("renders an em dash for null", () => {
    render(<StatusCell value={null} row={{}} column={{ key: "status" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });

  it("matches statusMap keys regardless of their case", () => {
    const { container } = render(
      <StatusCell
        value="Aprovado"
        row={{}}
        column={{ key: "status", statusMap: { APROVADO: "success" } }}
      />,
    );
    expect(container.querySelector(".text-success-text")).not.toBeNull();
  });
});

describe("BooleanCell", () => {
  afterEach(() => cleanup());

  it("renders a success icon for true and a muted icon for false", () => {
    const { container: t } = render(<BooleanCell value={true} row={{}} column={{ key: "ok" }} />);
    expect(t.querySelector(".text-success-text")).not.toBeNull();
    cleanup();
    const { container: f } = render(<BooleanCell value={false} row={{}} column={{ key: "ok" }} />);
    expect(f.querySelector(".text-success-text")).toBeNull();
    expect(f.querySelector(".text-muted-foreground")).not.toBeNull();
  });

  it("renders an em dash for null", () => {
    render(<BooleanCell value={null} row={{}} column={{ key: "ok" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });
});

describe("LinkCell", () => {
  afterEach(() => cleanup());

  it("interpolates the href template with row values", () => {
    render(
      <LinkCell value="Item 7" row={{ id: 7 }} column={{ key: "name", href: "/items/{id}" }} />,
    );
    const link = screen.getByRole("link", { name: "Item 7" });
    expect(link.getAttribute("href")).toBe("/items/7");
  });

  it("renders plain text when no href or entity mapping is present", () => {
    render(<LinkCell value="Plain" row={{}} column={{ key: "name" }} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Plain")).toBeDefined();
  });

  it("renders an em dash for null", () => {
    render(<LinkCell value={null} row={{}} column={{ key: "name" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });
});

describe("RichStatusCell", () => {
  afterEach(() => cleanup());

  it("draws the icon of the status, hidden from a screen reader", () => {
    const value = { label: "Sent", tone: "success", icon: "check" };
    render(<RichStatusCell value={value} row={{}} column={{ key: "s" }} />);
    const icon = screen.getByText("Sent").querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws only the text with no icon, or with one that nobody registered", () => {
    for (const icon of [undefined, "no-such-icon"]) {
      const value = { label: "Sent", tone: "success", icon };
      render(<RichStatusCell value={value} row={{}} column={{ key: "s" }} />);
      expect(screen.getByText("Sent").querySelector("svg")).toBeNull();
      cleanup();
    }
  });

  it("draws the icon of a status inside a list of links", () => {
    const value = [
      { label: "Ada", href: "/a", status: { label: "Sent", tone: "info", icon: "check" } },
    ];
    render(<LinkStatusCell value={value} row={{}} column={{ key: "s" }} />);
    expect(screen.getByText("Sent").querySelector("svg")).not.toBeNull();
  });

  it("renders the label from a structured status value", () => {
    render(
      <RichStatusCell
        value={{ label: "Connected", tone: "success" }}
        row={{}}
        column={{ key: "s" }}
      />,
    );
    expect(screen.getByText("Connected")).toBeDefined();
  });

  it("styles the pill from the tone", () => {
    render(
      <RichStatusCell value={{ label: "Down", tone: "danger" }} row={{}} column={{ key: "s" }} />,
    );
    expect(screen.getByText("Down").className).toContain("bg-destructive-subtle");
  });

  it("degrades an unknown tone to the neutral pill", () => {
    render(
      <RichStatusCell value={{ label: "Odd", tone: "plasma" }} row={{}} column={{ key: "s" }} />,
    );
    expect(screen.getByText("Odd").className).toContain("bg-muted");
  });
});

describe("Tone readers", () => {
  afterEach(() => cleanup());

  it("maps statusMap tones (danger, neutral) and degrades an unknown one to neutral", () => {
    const statusMap = { broken: "danger", parked: "neutral", odd: "destructive" };
    const column = { key: "s", statusMap };
    render(
      <>
        <StatusCell value="Broken" row={{}} column={column} />
        <StatusCell value="parked" row={{}} column={column} />
        <StatusCell value="odd" row={{}} column={column} />
      </>,
    );
    expect(screen.getByText("Broken").className).toContain("bg-destructive-subtle");
    expect(screen.getByText("parked").className).toContain("bg-muted");
    expect(screen.getByText("odd").className).toContain("bg-muted");
  });

  it("colours the annotated text and its badge from their tones", () => {
    render(
      <AnnotatedCell
        value={{ text: "Course A", tone: "warning", badge: { label: "N", tone: "success" } }}
        row={{}}
        column={{ key: "a" }}
      />,
    );
    expect(screen.getByText("Course A").className).toContain("text-warning-text");
    expect(screen.getByText("N").className).toContain("bg-success-subtle");
  });

  it("draws an annotated badge with an unknown tone as neutral", () => {
    render(
      <AnnotatedCell
        value={{ text: "Course B", badge: { label: "Q", tone: "plasma" } }}
        row={{}}
        column={{ key: "a" }}
      />,
    );
    expect(screen.getByText("Q").className).toContain("bg-muted");
  });

  it.each([
    ["an unknown", { value: 10, tone: "plasma" }],
    ["a missing", { value: 10 }],
    ["the neutral", { value: 10, tone: "neutral" }],
  ])("draws %s progress tone as the neutral primary bar", (_label, value) => {
    const { container } = render(<ProgressCell value={value} row={{}} column={{ key: "p" }} />);
    expect(container.querySelector(".bg-primary")).not.toBeNull();
    expect(container.querySelector(".bg-muted-foreground")).toBeNull();
  });

  it.each([
    ["an unknown", { text: "Course C", tone: "plasma" }],
    ["a missing", { text: "Course C" }],
    ["the neutral", { text: "Course C", tone: "neutral" }],
  ])("draws annotated text with %s tone as neutral plain text", (_label, value) => {
    render(<AnnotatedCell value={value} row={{}} column={{ key: "a" }} />);
    expect(screen.getByText("Course C").className).toBe("font-medium");
  });
});

describe("HtmlCell", () => {
  afterEach(() => cleanup());

  it("renders provided HTML markup", () => {
    const { container } = render(
      <HtmlCell value="<strong>bold</strong>" row={{}} column={{ key: "h" }} />,
    );
    expect(container.querySelector("strong")?.textContent).toBe("bold");
  });

  it("renders an em dash for an empty string", () => {
    render(<HtmlCell value="" row={{}} column={{ key: "h" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });

  it("renders an em dash for null", () => {
    render(<HtmlCell value={null} row={{}} column={{ key: "h" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });

  it("keeps benign markup: links, emphasis, line breaks and classes", () => {
    const { container } = render(
      <HtmlCell
        value={'<a href="/users/7" class="badge">Profile</a><br><em>note</em>'}
        row={{}}
        column={{ key: "h" }}
      />,
    );
    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/users/7");
    expect(link?.getAttribute("class")).toBe("badge");
    expect(container.querySelector("br")).not.toBeNull();
    expect(container.querySelector("em")?.textContent).toBe("note");
  });

  it("drops script and style elements", () => {
    const { container } = render(
      <HtmlCell
        value={"<script>window.pwned = 1</script><style>body{}</style><b>ok</b>"}
        row={{}}
        column={{ key: "h" }}
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("style")).toBeNull();
    expect(container.textContent).not.toContain("pwned");
    expect(container.querySelector("b")?.textContent).toBe("ok");
  });

  it("drops event handler attributes", () => {
    const { container } = render(
      <HtmlCell
        value={'<img src="x.png" onerror="alert(1)"><span onclick="alert(2)">hi</span>'}
        row={{}}
        column={{ key: "h" }}
      />,
    );
    expect(container.innerHTML).not.toContain("onerror");
    expect(container.innerHTML).not.toContain("onclick");
    expect(container.innerHTML).not.toContain("alert");
  });

  it("drops javascript: URLs", () => {
    const { container } = render(
      <HtmlCell value={'<a href="javascript:alert(1)">click</a>'} row={{}} column={{ key: "h" }} />,
    );
    expect(container.querySelector("a")?.getAttribute("href")).toBeNull();
    expect(container.textContent).toBe("click");
  });

  it("drops inline styles", () => {
    const { container } = render(
      <HtmlCell
        value={'<span style="position:fixed;inset:0">overlay</span>'}
        row={{}}
        column={{ key: "h" }}
      />,
    );
    expect(container.innerHTML).not.toContain("position:fixed");
  });
});

describe("LinkStatusCell", () => {
  afterEach(() => cleanup());

  const cell = (value: unknown) => {
    render(<LinkStatusCell value={value} row={{}} column={{ key: "copies" }} />);
  };

  it("lists each link with its state in words, and one with no address as text", () => {
    cell([
      { label: "School A", href: "/a", status: { label: "In place", tone: "success" } },
      { label: "School B", href: null, status: { label: "Failed", tone: "danger" } },
      { label: "School C", href: "javascript:alert(1)" },
    ]);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "School AIn place",
      "School BFailed",
      "School C",
    ]);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/a"]);

    // The click is of the link, and not of the row.
    const onRow = vi.fn();
    document.addEventListener("click", onRow);
    fireEvent.click(links[0]!);
    document.removeEventListener("click", onRow);
    expect(onRow).not.toHaveBeenCalled();
  });

  it.each([[null], [[]], ["text"]])("shows a dash for %j", (value) => {
    cell(value);
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});

describe("LinkGroupCell", () => {
  afterEach(() => cleanup());

  it("renders only items that have an href", () => {
    render(
      <LinkGroupCell
        value={[
          { label: "Edit", icon: "pencil", href: "/edit" },
          { label: "NoLink", icon: "x", href: null },
        ]}
        row={{}}
        column={{ key: "actions" }}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/edit");
  });

  it("renders an em dash for an empty array", () => {
    render(<LinkGroupCell value={[]} row={{}} column={{ key: "actions" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });
});

describe("AnnotatedCell", () => {
  afterEach(() => cleanup());

  it("renders a bare string value as plain text", () => {
    render(<AnnotatedCell value="just text" row={{}} column={{ key: "a" }} />);
    expect(screen.getByText("just text")).toBeDefined();
  });

  it("renders an em dash for null", () => {
    render(<AnnotatedCell value={null} row={{}} column={{ key: "a" }} />);
    expect(screen.getByText("—")).toBeDefined();
  });
});
