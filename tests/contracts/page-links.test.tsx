/**
 * What a link of a page opens: the cases u09, u10, u12 and u13 of
 * middag-io/test-cases, asked of the function and of each way an address gets
 * to the screen.
 */
import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { sanitizeHtmlToReact } from "@/base/partials/DataTable/sanitize-html";
import { MarkdownContent } from "@/base/partials/MarkdownContent";
import type { AllowedLinks } from "@/contracts/generated";
import { PageLink, PageLinksProvider, usePageLinks } from "@/engine/PageLinks";
import { I18nProvider } from "@/i18n/I18nProvider";
import { openLink, placeOf } from "@/lib/links";

import { mockRouter, mockUsePage } from "../setup";

const SITE = window.location.origin;

const OPENS: [string, AllowedLinks | undefined, "here" | "elsewhere" | null][] = [
  ["/people/7", undefined, "here"],
  ["https://example.org/a", undefined, "elsewhere"],
  ["javascript:alert(1)", undefined, null],
  [" JavaScript:alert(1)", undefined, null],
  ["java\nscript:alert(1)", undefined, null],
  ["data:text/html,x", undefined, null],
  ["//example.org/a", undefined, null],
  ["/\\example.org/a", undefined, null],
  ["/\t/example.org/a", undefined, null],
  [`${SITE}/people/7`, undefined, "here"],
  [SITE, undefined, "here"],
  [`${SITE}.example.org/`, undefined, null],
  [`http://${window.location.host}@example.org/`, undefined, null],
  ["http://example.org/a", undefined, null],
  ["http://example.org/a", { origins: ["http://example.org"] }, "elsewhere"],
  ["http://example.org.other.test/", { origins: ["http://example.org"] }, null],
  ["http://example.org:8080/a", { origins: ["http://example.org"] }, null],
  ["http://example.org:8080/a", { origins: ["http://example.org:8080"] }, "elsewhere"],
  ["mailto:office@example.org", undefined, null],
  ["tel:+12025550123", undefined, null],
  ["mailto:office@example.org", { schemes: ["mailto", "tel"] }, "elsewhere"],
  ["tel:+12025550123", { schemes: ["mailto", "tel"] }, "elsewhere"],
  ["tel:+12025550123", { schemes: ["mailto"] }, null],
  ["javascript:alert(1)", { schemes: ["mailto", "tel"] }, null],
  // No page may declare another scheme, whatever it sends.
  ["javascript:alert(1)", { schemes: ["javascript"] as never }, null],
  ["data:text/html,x", { schemes: ["data"] as never }, null],
  ["ftp://example.org/a", { schemes: ["ftp", "mailto"] as never }, null],
  ["", undefined, null],
];

const inPage = (children: ReactNode, allowed?: AllowedLinks) =>
  render(
    <I18nProvider>
      <PageLinksProvider allowed={allowed}>{children}</PageLinksProvider>
    </I18nProvider>,
  );

function Html({ html }: { html: string }) {
  const links = usePageLinks();
  return <>{sanitizeHtmlToReact(html, (href) => links.placeOf(href) !== null)}</>;
}

const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

beforeEach(() => {
  mockUsePage.mockReturnValue({ props: { locale: "en", theme: { strings: {} } }, url: "/" });
  mockRouter.visit.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each(OPENS)("%j with %j", (href, allowed, place) => {
  it(`is ${place ?? "only text"}`, () => {
    expect(placeOf(href, allowed)).toBe(place);
  });

  it.each([
    ["a link", <PageLink href={href}>Go</PageLink>],
    ["html", <Html html={`<p><a href="${escaped(href)}">Go</a></p>`} />],
    ["markdown", <MarkdownContent content={`[Go](<${href.replaceAll("\n", "&#10;")}>)`} />],
  ])("is so in %s", (name, element) => {
    // The markdown writes both of these in another way, and it is an address of this site.
    if (name === "markdown" && /[\\\t]/.test(href)) return;
    inPage(element, allowed);
    expect(screen.getByText("Go")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Go" }) !== null).toBe(place !== null);
  });

  it("is so for a button", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(openLink(href, allowed, { newTab: true })).toBe(place !== null);
    expect(open.mock.calls).toEqual(place ? [[href, "_blank", "noopener"]] : []);
  });
});

it("opens one of the app without leaving it, and leaves another to the browser", () => {
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  expect(openLink("/people/7", undefined)).toBe(true);
  expect(mockRouter.visit).toHaveBeenCalledExactlyOnceWith("/people/7");
  expect(openLink("https://example.org/", undefined)).toBe(true);
  expect(mockRouter.visit).toHaveBeenCalledTimes(1);
  expect(clicked).toHaveBeenCalledTimes(1);
});

it("draws an image only of an address that the page allows", () => {
  const images = (site: string) => `<img alt="A" src="${site}/a.png" srcset="//x.test/b.png 2x">`;
  inPage(
    <>
      <Html html={images("http://example.org")} />
      <Html html={images("https://example.org")} />
      <MarkdownContent content="![B](http://example.org/b.png) ![C](https://example.org/c.png)" />
    </>,
  );
  const drawn = screen.getAllByRole("img");
  expect(drawn.map((img) => img.getAttribute("src"))).toEqual([
    "https://example.org/a.png",
    "https://example.org/c.png",
  ]);
  expect(drawn[0]!.getAttribute("srcset")).toBeNull();
  expect(screen.getByText("A")).toBeVisible();
  expect(screen.getByText("B")).toBeVisible();
});

it("u09: what a person typed is text, and never code", () => {
  const typed = "<img src=x onerror=alert(1)>";
  const { container } = inPage(
    <>
      <PageLink href="/a">{typed}</PageLink>
      <Html html={typed} />
      <MarkdownContent content={typed} />
    </>,
  );
  expect(screen.getByRole("link", { name: typed })).toBeVisible();
  expect(container.querySelector("[onerror]")).toBeNull();
});

describe("a shell that is around the pages", () => {
  function Tel() {
    return usePageLinks().placeOf("tel:1") ? <p>opens</p> : <p>refused</p>;
  }
  const contract = { allowedLinks: { schemes: ["tel"] } };

  it("asks the page on the screen", () => {
    mockUsePage.mockReturnValue({ props: { contract }, url: "/" });
    render(<Tel />);
    expect(screen.getByText("opens")).toBeVisible();
  });

  it("does not answer for a page that is inside it", () => {
    mockUsePage.mockReturnValue({ props: { contract }, url: "/" });
    render(
      <PageLinksProvider allowed={undefined}>
        <Tel />
      </PageLinksProvider>,
    );
    expect(screen.getByText("refused")).toBeVisible();
  });
});
