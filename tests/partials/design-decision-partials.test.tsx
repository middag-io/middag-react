import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { Banner } from "@/base/partials/Banner";
import { Bleed } from "@/base/partials/Bleed";
import { DialogBody } from "@/base/partials/DialogBody";
import { InputPlain } from "@/base/partials/InputPlain";
import { SlidingTabsList } from "@/base/partials/SlidingTabsList";
import { Spot } from "@/base/partials/Spot";
import { I18nProvider } from "@/i18n/I18nProvider";
import { Tabs, TabsContent, TabsTrigger } from "@/primitives/reui/tabs";

describe("Banner", () => {
  afterEach(() => cleanup());

  it("announces errors as an alert with a localized prefix", () => {
    render(
      <I18nProvider>
        <Banner variant="error">The database is read-only.</Banner>
      </I18nProvider>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("Error:");
    expect(alert.textContent).toContain("The database is read-only.");
  });

  it("uses a status role for warning and info", () => {
    render(
      <I18nProvider>
        <Banner variant="info">Maintenance tonight.</Banner>
      </I18nProvider>,
    );
    expect(screen.getByRole("status").getAttribute("data-variant")).toBe("info");
  });
});

describe("Bleed", () => {
  afterEach(() => cleanup());

  it("turns space steps into negative margins on the token", () => {
    render(<Bleed inline="6" blockStart="4" data-testid="bleed" />);
    const el = screen.getByTestId("bleed");
    expect(el.style.marginInline).toBe("calc(var(--space-6) * -1)");
    expect(el.style.marginBlockStart).toBe("calc(var(--space-4) * -1)");
    expect(el.style.marginBlockEnd).toBe("");
  });
});

describe("InputPlain", () => {
  afterEach(() => cleanup());

  it("opts out of the focus ring", () => {
    render(<InputPlain aria-label="Search" />);
    expect(screen.getByLabelText("Search").getAttribute("data-focus-ring")).toBe("none");
  });
});

describe("DialogBody", () => {
  afterEach(() => cleanup());

  it("renders a scrolling region without cut markers when nothing is hidden", () => {
    render(<DialogBody data-testid="body">Content</DialogBody>);
    const el = screen.getByTestId("body");
    expect(el.getAttribute("data-slot")).toBe("dialog-body");
    expect(el.hasAttribute("data-cut-top")).toBe(false);
    expect(el.hasAttribute("data-cut-bottom")).toBe(false);
  });
});

describe("SlidingTabsList", () => {
  afterEach(() => cleanup());

  it("draws one decorative indicator and keeps tabs working", () => {
    render(
      <Tabs defaultValue="a">
        <SlidingTabsList>
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </SlidingTabsList>
        <TabsContent value="a">Panel A</TabsContent>
        <TabsContent value="b">Panel B</TabsContent>
      </Tabs>,
    );
    const list = screen.getByRole("tablist");
    expect(list.hasAttribute("data-tabs-indicator")).toBe(true);
    const indicators = list.querySelectorAll('[data-slot="tabs-indicator"]');
    expect(indicators).toHaveLength(1);
    expect(indicators[0].getAttribute("aria-hidden")).toBe("true");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "B" }), { button: 0 });
    expect(screen.getByRole("tab", { name: "B" }).getAttribute("data-state")).toBe("active");
  });
});

describe("SlidingTabsList focus ring", () => {
  afterEach(() => cleanup());

  it("marks focus that came from a pointer and clears it on keyboard use", () => {
    render(
      <Tabs defaultValue="a">
        <SlidingTabsList>
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </SlidingTabsList>
      </Tabs>,
    );
    const b = screen.getByRole("tab", { name: "B" });
    fireEvent.pointerDown(b);
    expect(b.hasAttribute("data-pointer-focus")).toBe(true);
    fireEvent.keyDown(b, { key: "ArrowLeft" });
    expect(b.hasAttribute("data-pointer-focus")).toBe(false);
  });
});

describe("Spot", () => {
  afterEach(() => cleanup());

  it("is decorative and tagged with its concept", () => {
    const { container } = render(<Spot name="no-results" tone="neutral" size={64} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("data-spot")).toBe("no-results");
    expect(svg?.getAttribute("width")).toBe("64");
  });
});
