/**
 * Visible text of a `richtext` value, for client validation.
 *
 * Lives outside the lazy rich-text chunk on purpose: the form schema builder
 * needs it for every form with a `richtext` field, and it must not pull the
 * editor in. Parsing goes through `hast-util-from-html`, which the main bundle
 * already carries, and never touches the DOM.
 */

import { fromHtml } from "hast-util-from-html";

type HastNode = ReturnType<typeof fromHtml> | ReturnType<typeof fromHtml>["children"][number];

const INVISIBLE = new Set(["script", "style", "template"]);

function collect(node: HastNode, out: string[]): void {
  if (node.type === "text") {
    out.push(node.value);
    return;
  }
  if (node.type === "element" && INVISIBLE.has(node.tagName)) return;
  if ("children" in node) {
    for (const child of node.children) collect(child as HastNode, out);
  }
}

/**
 * The text a reader sees in a `richtext` value: a string without tags is the
 * text itself; HTML gives the concatenated text of its nodes.
 */
export function richtextPlainText(value: unknown): string {
  if (typeof value !== "string" || value === "") return "";
  if (!value.includes("<")) return value;
  const out: string[] = [];
  collect(fromHtml(value, { fragment: true }), out);
  return out.join("");
}
