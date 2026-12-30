/**
 * HTML in and out of the `richtext` editor.
 *
 * Value format: an HTML fragment made of p, br, strong, b, em, i, a[href]
 * (http, https, mailto, tel or a relative URL), ul, ol and li; an empty editor is
 * ''. A string without tags is read as plain-text paragraphs, one per line.
 *
 * Every value goes through one allowlist (`RICHTEXT_SCHEMA`) on the way in and
 * on the way out. Incoming HTML is sanitised, parsed into an inert document
 * (scripts do not run and images do not load there) and turned into editor
 * nodes; no string is ever written to the live DOM. The editor output is
 * sanitised again before it is reported, which also drops the classes and
 * inline styles the editor adds.
 *
 * This reduces what a client can send, but the host still sanitises the HTML
 * when it stores it and when it displays it: client output is never trusted.
 *
 * Lives in the lazy rich-text chunk with `RichTextField`.
 */

import { $generateHtmlFromNodes, $generateNodesFromDOM } from "@lexical/html";
import { LinkNode } from "@lexical/link";
import { ListItemNode, ListNode } from "@lexical/list";
import { fromHtml } from "hast-util-from-html";
import { sanitize, type Schema } from "hast-util-sanitize";
import { toHtml } from "hast-util-to-html";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isDecoratorNode,
  $isElementNode,
  $isTextNode,
  COMMAND_PRIORITY_HIGH,
  FORMAT_TEXT_COMMAND,
  IS_BOLD,
  IS_ITALIC,
  TextNode,
  type Klass,
  type LexicalEditor,
  type LexicalNode,
  type ParagraphNode,
} from "lexical";

import { browserUrlTarget } from "@/base/utils/url-target";

// hast types, taken from the parser so no extra type package is needed.
type Root = ReturnType<typeof fromHtml>;
type RootContent = Root["children"][number];
type Element = Extract<RootContent, { type: "element" }>;
type ElementContent = Element["children"][number];

/** The only element nodes the editor knows besides paragraphs and text. */
export const RICHTEXT_NODES: ReadonlyArray<Klass<LexicalNode>> = [ListNode, ListItemNode, LinkNode];

/** The allowlist every richtext value passes, in and out. */
export const RICHTEXT_SCHEMA: Schema = {
  tagNames: ["p", "br", "strong", "b", "em", "i", "a", "ul", "ol", "li"],
  attributes: { a: ["href"] },
  protocols: { href: ["http", "https", "mailto", "tel"] },
  ancestors: { li: ["ul", "ol"] },
  strip: ["script", "style"],
  allowComments: false,
  allowDoctypes: false,
};

/**
 * Whether the value may hold a link target: http, https, mailto, tel or a
 * relative URL. Which of them opens is of the page.
 * Protocol-relative targets ("//host", and a slash or backslash a browser
 * reads as one) are refused, as is anything with another scheme.
 */
export function isAllowedRichtextHref(href: unknown): boolean {
  if (typeof href !== "string") return false;
  // Read the target as a browser's URL parser does: tab, CR and LF are dropped
  // anywhere, and C0 controls and spaces at either end. Otherwise "/\t/host"
  // would pass as a relative URL and open as "//host".
  const url = browserUrlTarget(href);
  if (url === "") return false;
  if (url.startsWith("//") || url.startsWith("/\\") || url.startsWith("\\")) return false;
  if (url.startsWith("/") || url.startsWith("?") || url.startsWith("#")) return true;

  try {
    const { protocol } = new URL(url);
    return ["http:", "https:", "mailto:", "tel:"].includes(protocol);
  } catch {
    // No scheme: a relative reference.
    return !/^[a-z][a-z0-9+.-]*:/i.test(url);
  }
}

// Block elements outside the allowlist become paragraphs (instead of being
// unwrapped into the surrounding text), so headings and divs keep their text
// on lines of their own.
const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "caption",
  "center",
  "dd",
  "details",
  "div",
  "dt",
  "figcaption",
  "figure",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "legend",
  "main",
  "nav",
  "pre",
  "section",
  "summary",
  "td",
  "th",
]);

const CONTAINER_TAGS = new Set(["p", "li", "ul", "ol"]);

function hasBlockDescendant(node: Element): boolean {
  return node.children.some(
    (child) =>
      child.type === "element" &&
      (BLOCK_TAGS.has(child.tagName) ||
        CONTAINER_TAGS.has(child.tagName) ||
        hasBlockDescendant(child)),
  );
}

/** Renames leaf block elements to `p`, unless they sit inside a p or li. */
function blocksToParagraphs(parent: Root | Element, insideTextBlock: boolean): void {
  for (const child of parent.children) {
    if (child.type !== "element") continue;
    const nested = insideTextBlock || child.tagName === "p" || child.tagName === "li";
    if (!insideTextBlock && BLOCK_TAGS.has(child.tagName) && !hasBlockDescendant(child)) {
      child.tagName = "p";
      child.properties = {};
    }
    blocksToParagraphs(child, nested);
  }
}

/** Says whether a link target stays. */
export type AllowHref = (href: string) => boolean;

/** Unwraps links with a refused target and collapses `<b><strong>` and `<i><em>`. */
function tidy(parent: Root | Element, allow: AllowHref): void {
  const next: Array<RootContent | ElementContent> = [];
  for (const child of parent.children) {
    if (child.type !== "element") {
      next.push(child);
      continue;
    }
    tidy(child, allow);
    const { href } = child.properties;
    if (child.tagName === "a" && !(isAllowedRichtextHref(href) && allow(String(href)))) {
      next.push(...child.children);
      continue;
    }
    const only = child.children.length === 1 ? child.children[0] : undefined;
    if (
      only?.type === "element" &&
      ((child.tagName === "b" && only.tagName === "strong") ||
        (child.tagName === "i" && only.tagName === "em"))
    ) {
      next.push(only);
      continue;
    }
    next.push(child);
  }
  parent.children = next as typeof parent.children;
}

/** Reduces an HTML string to the richtext allowlist. */
export function sanitizeRichtextHtml(html: string, allow: AllowHref = () => true): string {
  const tree = fromHtml(html, { fragment: true });
  blocksToParagraphs(tree, false);
  const clean = sanitize(tree, RICHTEXT_SCHEMA) as Root;
  tidy(clean, allow);
  return toHtml(clean);
}

function isBlock(node: LexicalNode): boolean {
  return ($isElementNode(node) || $isDecoratorNode(node)) && !node.isInline();
}

/** Wraps runs of inline nodes left at the root in paragraphs. */
function $wrapInline(nodes: LexicalNode[]): LexicalNode[] {
  const out: LexicalNode[] = [];
  let paragraph: ParagraphNode | null = null;
  for (const node of nodes) {
    if (isBlock(node)) {
      paragraph = null;
      out.push(node);
      continue;
    }
    // Whitespace between blocks is not content.
    if (!paragraph && $isTextNode(node) && node.getTextContent().trim() === "") continue;
    if (!paragraph) {
      paragraph = $createParagraphNode();
      out.push(paragraph);
    }
    paragraph.append(node);
  }
  return out;
}

/**
 * Replaces the editor content with a richtext value. Call inside
 * `editor.update()`.
 */
export function $importRichtext(editor: LexicalEditor, value: unknown, allow?: AllowHref): void {
  const text = typeof value === "string" ? value : "";
  let blocks: LexicalNode[] = [];

  if (text.trim() === "") {
    // Nothing to load: the editor gets one empty paragraph below.
  } else if (!text.includes("<")) {
    blocks = text.split(/\r\n|\r|\n/).map((line) => {
      const paragraph = $createParagraphNode();
      if (line !== "") paragraph.append($createTextNode(line));
      return paragraph;
    });
  } else {
    const dom = new DOMParser().parseFromString(sanitizeRichtextHtml(text, allow), "text/html");
    blocks = $wrapInline($generateNodesFromDOM(editor, dom));
  }

  if (blocks.length === 0) blocks = [$createParagraphNode()];
  const root = $getRoot();
  root.clear();
  root.append(...blocks);
}

/**
 * The editor content as a richtext value: '' when there is no visible text,
 * otherwise sanitised HTML. Call inside `editor.read()` or an update.
 */
export function $exportRichtext(editor: LexicalEditor): string {
  if ($getRoot().getTextContent().trim() === "") return "";
  return sanitizeRichtextHtml($generateHtmlFromNodes(editor, null));
}

const ALLOWED_FORMAT = IS_BOLD | IS_ITALIC;

/**
 * Keeps the editor within what the value format can hold:
 * - links with a refused target are unwrapped, keeping their text (this also
 *   covers pasted content, which is imported the same way);
 * - text keeps bold and italic only, and no inline style;
 * - format commands other than bold and italic are swallowed, so the editor
 *   never shows formatting the output would drop.
 *
 * Returns the function that removes the rules.
 */
export function registerRichtextRules(
  editor: LexicalEditor,
  allow: AllowHref = () => true,
): () => void {
  const removeLink = editor.registerNodeTransform(LinkNode, (node) => {
    if (isAllowedRichtextHref(node.getURL()) && allow(node.getURL())) return;
    for (const child of node.getChildren()) node.insertBefore(child);
    node.remove();
  });
  const removeText = editor.registerNodeTransform(TextNode, (node) => {
    const format = node.getFormat();
    if ((format & ~ALLOWED_FORMAT) !== 0) node.setFormat(format & ALLOWED_FORMAT);
    if (node.getStyle() !== "") node.setStyle("");
  });
  const removeFormat = editor.registerCommand(
    FORMAT_TEXT_COMMAND,
    (format) => format !== "bold" && format !== "italic",
    COMMAND_PRIORITY_HIGH,
  );
  return () => {
    removeLink();
    removeText();
    removeFormat();
  };
}
