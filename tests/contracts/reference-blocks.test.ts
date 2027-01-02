/**
 * The examples of docs/reference/blocks.md, each one checked against the contract:
 * it is accepted, and it has no key that the contract would drop. A schema does
 * not say everything (the rows of a table are free), so still open what you change.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import * as schemas from "../../src/contracts/generated/schemas";

interface Schema {
  safeParse(value: unknown): { data?: unknown; error?: { issues: unknown[] } };
}

const examples = [
  ...readFileSync("docs/reference/blocks.md", "utf8").matchAll(/^```ts\n([\s\S]*?)^```/gm),
].map(([, code]) => new Function(`return (${code})`)() as { type: string; data: unknown });

const schemaOf = (type: string) => {
  const name = type.replace(/(?:^|_)(\w)/g, (_, letter: string) => letter.toUpperCase());
  return (schemas as unknown as Record<string, Schema | undefined>)[`${name}BlockDataSchema`];
};

describe("the block examples of the reference", () => {
  it("has a contract for each one, but for the blocks of Pro", () => {
    expect(examples.filter(({ type }) => !schemaOf(type)).map(({ type }) => type)).toEqual([
      "form_builder",
      "sentence_builder",
      "condition_tree",
      "tabbed_panel",
      "workflow_progress",
      "chart_panel",
      "flow_editor",
      "kanban_board",
    ]);
  });

  it.each(examples.filter(({ type }) => schemaOf(type)))("$type", ({ type, data }) => {
    const parsed = schemaOf(type)!.safeParse(data);
    expect(parsed.error?.issues).toBeUndefined();
    expect(parsed.data).toEqual(data);
  });
});
