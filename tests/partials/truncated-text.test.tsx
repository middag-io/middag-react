/**
 * A cut line can be read whole (#206): TruncatedText shows the tooltip only
 * when the text is actually cut, and a table cell gets a `title` only then.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { titleWhenCut } from "@/base/partials/DataTable/title-when-cut";
import { TruncatedText } from "@/base/partials/TruncatedText";

/** jsdom lays nothing out: give the element the widths of a cut or a fitting line. */
function widths(element: HTMLElement, scroll: number, client: number): void {
  Object.defineProperty(element, "scrollWidth", { configurable: true, value: scroll });
  Object.defineProperty(element, "clientWidth", { configurable: true, value: client });
}

afterEach(() => cleanup());

describe("TruncatedText", () => {
  it("shows the whole text in a tooltip on focus when the line is cut", async () => {
    render(
      <TruncatedText asChild>
        <a href="/reports">Quarterly enrolment report for every course</a>
      </TruncatedText>,
    );
    const link = screen.getByRole("link");
    widths(link, 400, 120);

    fireEvent.focus(link);

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Quarterly enrolment report for every course",
    );
    // The screen reader already reads the link text: no second description.
    expect(link).not.toHaveAttribute("aria-describedby");
  });

  it("shows no tooltip when the text fits", () => {
    render(
      <TruncatedText asChild>
        <a href="/reports">Reports</a>
      </TruncatedText>,
    );
    const link = screen.getByRole("link");
    widths(link, 60, 120);

    fireEvent.focus(link);

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("keeps the caller's element, slot and class, and cuts the line", () => {
    render(
      <TruncatedText as="h1" data-slot="page-title" className="font-bold">
        Settings
      </TruncatedText>,
    );
    const heading = screen.getByRole("heading", { level: 1, name: "Settings" });

    expect(heading).toHaveAttribute("data-slot", "page-title");
    expect(heading.className).toContain("truncate");
    expect(heading.className).toContain("font-bold");
  });
});

describe("titleWhenCut", () => {
  function Cell() {
    return <td onMouseEnter={titleWhenCut}>A very long course name that does not fit</td>;
  }

  function renderCell() {
    render(
      <table>
        <tbody>
          <tr>
            <Cell />
          </tr>
        </tbody>
      </table>,
    );
    return screen.getByRole("cell");
  }

  it("gives a cut cell its whole text as a title on hover", () => {
    const cell = renderCell();
    widths(cell, 400, 120);

    fireEvent.mouseEnter(cell);

    expect(cell).toHaveAttribute("title", "A very long course name that does not fit");
  });

  it("gives a cell that fits no title", () => {
    const cell = renderCell();
    widths(cell, 100, 120);

    fireEvent.mouseEnter(cell);

    expect(cell).not.toHaveAttribute("title");
  });
});
