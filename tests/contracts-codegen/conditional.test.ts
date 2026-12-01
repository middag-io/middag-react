import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  build,
  compareContracts,
  emitZod,
  sha256,
  writeSource,
} from "../../packages/contracts-codegen/lib/index.mjs";

const FIXTURE = resolve(__dirname, "fixtures/typed-blocks.schema.json");

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Run the generator on a schema file and evaluate the emitted zod module. */
async function generated(raw: string) {
  const dir = mkdtempSync(join(tmpdir(), "contracts-codegen-cond-"));
  dirs.push(dir);
  mkdirSync(join(dir, "schema"));
  writeFileSync(join(dir, "schema/a.json"), raw);
  writeFileSync(
    join(dir, "contracts.config.json"),
    JSON.stringify({
      packageName: "@test/contracts",
      schemas: ["a.json"],
      idPrefix: "https://ui-docs.middag.io/",
      forbiddenIds: [],
      out: "src/generated",
      producer: "middag-io/ui",
      commands: { generate: "gen", check: "check" },
    }),
  );
  writeSource(dir, {
    repository: "middag-io/middag-php-ui",
    ref: "v1.0.0",
    sha: "abc",
    path: "schema",
    files: { "a.json": sha256(raw) },
  });
  const out = await build(dir);
  const js = ts.transpileModule(out.files["schemas.ts"], {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const names = [...js.matchAll(/^export const (\w+) =/gm)].map((m) => m[1]);
  const body =
    js.replace(/^import .*$/gm, "").replace(/^export const /gm, "const ") +
    `\nreturn { ${names.join(", ")} };`;
  const schemas = new Function("z", body)(z) as Record<string, z.ZodType>;
  return { schemas, types: out.files["types.ts"], zod: out.files["schemas.ts"] };
}

const block = (type: string, data: unknown, extra: Record<string, unknown> = {}) => ({
  type,
  key: "b1",
  data,
  ...extra,
});

const formPanel = {
  action: "/save",
  method: "post",
  schema: [
    {
      kind: "section",
      id: "s",
      label: "Main",
      children: [
        {
          kind: "field",
          key: "name",
          component: "text",
          props: { label: "Name" },
        },
      ],
    },
  ],
  values: {},
  errors: {},
  meta: {},
};

describe("conditional allOf (typed block payloads)", () => {
  it("binds data to the typed payload and keeps the sibling properties", async () => {
    const { schemas } = await generated(readFileSync(FIXTURE, "utf8"));
    const Block = schemas.BlockDescriptorSchema;

    // A typed block with a valid payload passes.
    expect(Block.safeParse(block("metric_card", { value: 3, label: "Users" })).success).toBe(true);
    // A typed block with the open fallback payload fails.
    expect(Block.safeParse(block("metric_card", [])).success).toBe(false);
    expect(Block.safeParse(block("metric_card", { nope: 1 })).success).toBe(false);
    // The sibling properties are still validated.
    expect(Block.safeParse({ type: "metric_card", data: { value: 1, label: "x" } }).success).toBe(
      false,
    );
    // A custom block type keeps the open data (object or empty list).
    expect(Block.safeParse(block("acme_widget", { anything: [1, 2] })).success).toBe(true);
    expect(Block.safeParse(block("acme_widget", [])).success).toBe(true);
    expect(Block.safeParse(block("acme_widget", "text")).success).toBe(false);
    // A form_panel block validates against FormPanelBlockData.
    expect(Block.safeParse(block("form_panel", formPanel)).success).toBe(true);
    expect(Block.safeParse(block("form_panel", { ...formPanel, method: "delete" })).success).toBe(
      false,
    );
    expect(schemas.FormPanelBlockDataSchema.safeParse(formPanel).success).toBe(true);
  });

  it("emits the fallback arm as a string that is none of the listed values", async () => {
    const { zod, types } = await generated(readFileSync(FIXTURE, "utf8"));
    expect(zod).toContain('z.literal("form_panel")');
    expect(zod).toContain('.refine((v) => !["form_panel","metric_card"].includes(v)');
    expect(types).toMatch(/type: "form_panel";/);
    expect(types).toMatch(/type: string;/);
  });

  it("combines plain allOf parts with the sibling object instead of dropping it", () => {
    const { body } = emitZod({
      defs: {
        Box: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "string" } },
          allOf: [{ type: "object", properties: { extra: { type: "number" } } }],
        },
      },
      typesModule: "./types.js",
    });
    expect(body).toContain('"id": z.string()');
    expect(body).toContain("z.intersection(");
  });

  it("rejects a base discriminator that is an enum or const, naming its path", () => {
    for (const disc of [{ type: "string", enum: ["a", "b"] }, { const: "a" }]) {
      expect(() =>
        emitZod({
          defs: {
            Box: {
              type: "object",
              properties: { type: disc },
              allOf: [{ if: { properties: { type: { const: "a" } } }, then: { properties: {} } }],
            },
          },
          typesModule: "./types.js",
        }),
      ).toThrow(/Box\.type: .*must be a free string/);
    }
  });

  it("throws, naming the path, on an if/then shape it does not understand", () => {
    const emit = (allOf: unknown[]) =>
      emitZod({
        defs: {
          Box: {
            type: "object",
            properties: { type: { type: "string" } },
            allOf,
          },
        },
        typesModule: "./types.js",
      });
    expect(() =>
      emit([{ if: { properties: { type: { enum: ["a"] } } }, then: { required: ["x"] } }]),
    ).toThrow(/Box\.allOf\[0\]/);
    expect(() =>
      emit([
        {
          if: { properties: { type: { const: "a" } } },
          then: { properties: {} },
          else: { required: ["x"] },
        },
      ]),
    ).toThrow(/else is not supported/);
    expect(() =>
      emitZod({
        defs: { Box: { if: { properties: {} }, then: {} } },
        typesModule: "./types.js",
      }),
    ).toThrow(/unsupported if\/then/);
  });
});

describe("compat of conditional bindings", () => {
  const open = {
    type: "object",
    required: ["type", "data"],
    properties: { type: { type: "string" }, data: { type: "object" } },
  };
  const bound = {
    ...open,
    allOf: [
      {
        if: { properties: { type: { const: "a" } }, required: ["type"] },
        then: { properties: { data: { $ref: "#/$defs/AData" } } },
      },
    ],
  };
  const contract = (defs: Record<string, unknown>) => ({ version: "1", defs });

  it("reports a conditional binding added to an open data as breaking, with its path", () => {
    const report = compareContracts(
      contract({ Block: open }),
      contract({ Block: bound, AData: { type: "object" } }),
    );
    expect(report.level).toBe("breaking");
    expect(report.breaks).toContain("Block: allOf added");
  });

  it("reports a changed then as breaking", () => {
    const next = structuredClone(bound);
    next.allOf[0].then.properties.data = { $ref: "#/$defs/BData" };
    const report = compareContracts(contract({ Block: bound }), contract({ Block: next }));
    expect(report.breaks).toContain("Block.allOf[0]: then changed");
  });

  it("keeps an unchanged binding plus a new optional property additive", () => {
    const next = {
      ...bound,
      properties: { ...bound.properties, note: { type: "string" } },
    };
    const report = compareContracts(contract({ Block: bound }), contract({ Block: next }));
    expect(report.level).toBe("additive");
    expect(report.breaks).toEqual([]);
  });
});
