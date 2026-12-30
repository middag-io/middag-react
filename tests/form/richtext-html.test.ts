import { createHeadlessEditor } from "@lexical/headless";
import { $createLinkNode } from "@lexical/link";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  FORMAT_TEXT_COMMAND,
  type LexicalEditor,
} from "lexical";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  $exportRichtext,
  $importRichtext,
  isAllowedRichtextHref,
  registerRichtextRules,
  RICHTEXT_NODES,
  sanitizeRichtextHtml,
} from "@/base/form/fields/richtext-html";

function makeEditor(allow?: (href: string) => boolean): LexicalEditor {
  const editor = createHeadlessEditor({
    nodes: [...RICHTEXT_NODES],
    onError: (error) => {
      throw error;
    },
  });
  registerRichtextRules(editor, allow);
  return editor;
}

/** Loads a value into a fresh editor and reads the value back. */
function roundTrip(value: unknown): string {
  const editor = makeEditor();
  editor.update(() => $importRichtext(editor, value), { discrete: true });
  return editor.read(() => $exportRichtext(editor));
}

const XSS_VECTORS = [
  "<script>alert(1)</script>",
  "<img src=x onerror=alert(1)>",
  '<a href="javascript:alert(1)">x</a>',
  '<a href="JaVaScRiPt:alert(1)">x</a>',
  '<a href=" javascript:alert(1)">x</a>',
  '<a href="&#106;avascript:alert(1)">x</a>',
  '<a href="data:text/html,<script>alert(1)</script>">x</a>',
  '<a href="vbscript:msgbox(1)">x</a>',
  '<p style="background:url(javascript:alert(1))">styled</p>',
  '<p onclick="alert(1)">clicked</p>',
  "<svg><script>alert(1)</script></svg>",
  '<iframe src="https://evil.example"></iframe>',
  '<form><button formaction="javascript:alert(1)">go</button></form>',
  '<math><mi xlink:href="javascript:alert(1)">m</mi></math>',
  "<!-- x -->",
  "<style>p { color: red }</style>",
];

function expectInert(html: string): void {
  expect(html).not.toMatch(/<script/i);
  expect(html).not.toMatch(/\son\w+=/i);
  expect(html).not.toMatch(/javascript:/i);
  expect(html).not.toMatch(/vbscript:/i);
  expect(html).not.toMatch(/data:/i);
  expect(html).not.toMatch(/style=/i);
  expect(html).not.toMatch(/<(img|iframe|svg|math|form|button|style)\b/i);
  expect(html).not.toContain("<!--");
}

describe("richtext value round trip", () => {
  it("keeps paragraphs, bold, italic, links and lists", () => {
    const html =
      '<p>Hello <strong>bold</strong> and <em>italic</em> <a href="https://example.com/x">link</a></p>' +
      "<ul><li>one</li><li>two</li></ul><ol><li>first</li></ol>";
    expect(roundTrip(html)).toBe(html);
  });

  it("reads b and i as bold and italic", () => {
    expect(roundTrip("<p><b>a</b> <i>b</i></p>")).toBe("<p><strong>a</strong> <em>b</em></p>");
  });

  it("keeps line breaks and relative and mailto links", () => {
    const html =
      '<p>a<br>b <a href="/course/1">rel</a> <a href="mailto:x@example.com">mail</a></p>';
    expect(roundTrip(html)).toBe(html);
  });

  it("reads a string without tags as paragraphs, one per line", () => {
    expect(roundTrip("first line\nsecond & third")).toBe(
      "<p>first line</p><p>second &#x26; third</p>",
    );
  });

  it("turns headings and divs into paragraphs without losing text", () => {
    expect(roundTrip("<h1>Title</h1><div>Body <b>text</b></div>")).toBe(
      "<p>Title</p><p>Body <strong>text</strong></p>",
    );
  });

  it("wraps loose inline content in a paragraph", () => {
    expect(roundTrip("loose <b>text</b>")).toBe("<p>loose <strong>text</strong></p>");
  });

  it("reads '', null and invisible content as ''", () => {
    for (const value of ["", null, undefined, 42, "<p></p>", "<p> </p>", "<p><br></p>", "   "]) {
      expect(roundTrip(value), String(value)).toBe("");
    }
  });

  it("emits '' for an emptied editor, never an empty paragraph", () => {
    const editor = makeEditor();
    editor.update(() => $importRichtext(editor, "<p>text</p>"), { discrete: true });
    editor.update(
      () => {
        $getRoot().clear().append($createParagraphNode());
      },
      { discrete: true },
    );
    expect(editor.read(() => $exportRichtext(editor))).toBe("");
  });
});

describe("richtext links", () => {
  it("accepts http, https, mailto and relative targets", () => {
    for (const href of [
      "http://a.example",
      "https://a.example/x?y#z",
      "mailto:a@example.com",
      "/path",
      "path/to",
      "?q=1",
      "#top",
    ]) {
      expect(isAllowedRichtextHref(href), href).toBe(true);
    }
  });

  it("refuses other schemes and protocol-relative targets", () => {
    for (const href of [
      "javascript:alert(1)",
      " javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,x",
      "vbscript:x",
      "ftp://a.example",
      "//evil.example",
      "/\\evil.example",
      "\\\\evil.example",
      "",
      "   ",
      undefined,
    ]) {
      expect(isAllowedRichtextHref(href), String(href)).toBe(false);
    }
  });

  it("refuses protocol-relative targets hidden by tab, newline or control characters", () => {
    for (const href of [
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r\\evil.example",
      "\u0000//evil.example",
      "\u0001 //evil.example",
      "\t//evil.example\u0000",
    ]) {
      expect(isAllowedRichtextHref(href), JSON.stringify(href)).toBe(false);
    }
  });

  it("unwraps imported links whose target hides a protocol-relative URL", () => {
    expect(roundTrip('<p><a href="/&#9;/evil.example">a</a></p>')).toBe("<p>a</p>");
    expect(roundTrip('<p><a href="/&#10;/evil.example">b</a></p>')).toBe("<p>b</p>");
    expect(roundTrip('<p><a href="/\t/evil.example">c</a></p>')).toBe("<p>c</p>");
    expect(roundTrip('<p><a href="&#0;//evil.example">d</a></p>')).toBe("<p>d</p>");
  });

  it("unwraps a refused link and keeps its text", () => {
    expect(roundTrip('<p><a href="//evil.example">keep me</a></p>')).toBe("<p>keep me</p>");
  });

  it("unwraps a link node with a refused target created in the editor", () => {
    const editor = makeEditor();
    editor.update(
      () => {
        const link = $createLinkNode("javascript:alert(1)").append($createTextNode("text"));
        $getRoot().clear().append($createParagraphNode().append(link));
      },
      { discrete: true },
    );
    expect(editor.read(() => $exportRichtext(editor))).toBe("<p>text</p>");
  });

  it("unwraps a new link that the page does not allow", () => {
    const editor = makeEditor((href) => href.startsWith("https:"));
    editor.update(
      () => {
        const [refused, kept] = ["mailto:a@example.org", "https://example.org"].map((href) =>
          $createLinkNode(href).append($createTextNode("text")),
        );
        $getRoot()
          .clear()
          .append($createParagraphNode().append(refused!), $createParagraphNode().append(kept!));
      },
      { discrete: true },
    );
    expect(editor.read(() => $exportRichtext(editor))).toBe(
      '<p>text</p><p><a href="https://example.org">text</a></p>',
    );
  });
});

describe("richtext formats", () => {
  it("drops formats other than bold and italic", () => {
    expect(roundTrip("<p><u>under</u> <s>strike</s> <code>code</code> <b>bold</b></p>")).toBe(
      "<p>under strike code <strong>bold</strong></p>",
    );
  });

  it("swallows format commands other than bold and italic", () => {
    const editor = makeEditor();
    expect(editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline")).toBe(true);
    expect(editor.dispatchCommand(FORMAT_TEXT_COMMAND, "code")).toBe(true);
    expect(editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold")).toBe(false);
    expect(editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic")).toBe(false);
  });
});

describe("richtext sanitising", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(XSS_VECTORS)("neutralises %s on the way in and out", (vector) => {
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});

    expectInert(sanitizeRichtextHtml(vector));
    expectInert(roundTrip(vector));
    expectInert(roundTrip(`<p>before</p>${vector}<p>after</p>`));

    expect(alert).not.toHaveBeenCalled();
  });

  it("keeps the readable text of neutralised content", () => {
    expect(roundTrip('<p onclick="alert(1)">clicked</p>')).toBe("<p>clicked</p>");
    expect(roundTrip('<p style="color:red">styled</p>')).toBe("<p>styled</p>");
    expect(roundTrip('<a href="javascript:alert(1)">label</a>')).toBe("<p>label</p>");
    expect(roundTrip('<form><button formaction="javascript:alert(1)">go</button></form>')).toBe(
      "<p>go</p>",
    );
    expect(roundTrip("<p>a</p><!-- x --><style>p{}</style><p>b</p>")).toBe("<p>a</p><p>b</p>");
  });

  it("keeps only the allowlisted attributes", () => {
    expect(
      sanitizeRichtextHtml(
        '<p class="x" id="y" dir="ltr"><a href="https://a.example" target="_blank" rel="x" title="t">l</a></p>',
      ),
    ).toBe('<p><a href="https://a.example">l</a></p>');
  });

  it("drops list items outside a list", () => {
    expect(sanitizeRichtextHtml("<li>orphan</li>")).toBe("orphan");
  });
});
