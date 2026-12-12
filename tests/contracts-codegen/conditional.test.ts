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

describe("guarded conditional refinements (server-mode dense_table keys)", () => {
  const RESERVED = ["p", "page", "paged", "s", "search", "order", "orderby", "route", "id"];
  const guarded = {
    if: {
      properties: { type: { const: "dense_table" } },
      required: ["type"],
      not: {
        properties: {
          meta: { properties: { clientSide: { const: true } }, required: ["clientSide"] },
        },
        required: ["meta"],
      },
    },
    then: {
      properties: {
        key: {
          pattern: "^[a-z][a-z0-9_]*$",
          not: { enum: RESERVED, "x-enum-policy": "control" },
        },
      },
    },
  };
  const blockDef = (allOf: unknown[]) => ({
    type: "object",
    required: ["type", "key", "data"],
    properties: {
      type: { type: "string" },
      key: { type: "string" },
      data: { type: "object", additionalProperties: true },
      meta: { type: "object", additionalProperties: true },
    },
    allOf,
    additionalProperties: false,
  });
  const schemaOf = (allOf: unknown[]) =>
    JSON.stringify({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: "https://ui-docs.middag.io/schemas/guarded.json",
      "x-contract-version": "1",
      $defs: {
        TableData: {
          type: "object",
          required: ["rows"],
          properties: { rows: { type: "array" } },
        },
        BlockDescriptor: blockDef(allOf),
      },
    });
  const bind = {
    if: { properties: { type: { const: "dense_table" } }, required: ["type"] },
    then: { properties: { data: { $ref: "#/$defs/TableData" } } },
  };
  const table = (key: string, meta?: Record<string, unknown>) => ({
    type: "dense_table",
    key,
    data: { rows: [] },
    ...(meta ? { meta } : {}),
  });

  it("parses the guarded item and refines the branch key unless meta.clientSide is true", async () => {
    const { schemas, zod, types } = await generated(schemaOf([bind, guarded]));
    const Block = schemas.BlockDescriptorSchema;

    expect(Block.safeParse(table("users_list")).success).toBe(true);
    expect(Block.safeParse(table("page")).success).toBe(false);
    expect(Block.safeParse(table("Bad-Key")).success).toBe(false);
    expect(Block.safeParse(table("page", { clientSide: false })).success).toBe(false);
    expect(Block.safeParse(table("page", { clientSide: true })).success).toBe(true);
    expect(Block.safeParse(table("Bad-Key", { clientSide: true })).success).toBe(true);
    // The binding of data still holds on the refined branch.
    expect(Block.safeParse({ ...table("users_list"), data: { nope: 1 } }).success).toBe(false);
    // Other block types keep any key.
    expect(Block.safeParse({ type: "acme", key: "page", data: {} }).success).toBe(true);

    expect(zod).toContain("if (v.meta?.clientSide === true) return;");
    // The key keeps its type and the refinement is not a type-level arm.
    expect(zod).toMatch(/"type": z\.literal\("dense_table"\),\n\s+"key": z\.string\(\),/);
    expect(types).not.toContain("clientSide");
    expect(types).not.toMatch(/key: "/);
  });

  it("merges an unguarded constraint-only then property into the base string", async () => {
    const refineOnly = {
      if: { properties: { type: { const: "dense_table" } }, required: ["type"] },
      then: { properties: { key: { pattern: "^[a-z]+$", not: { enum: ["page"] } } } },
    };
    const { schemas, zod } = await generated(schemaOf([bind, refineOnly]));
    const Block = schemas.BlockDescriptorSchema;
    expect(Block.safeParse(table("users")).success).toBe(true);
    expect(Block.safeParse(table("page")).success).toBe(false);
    expect(Block.safeParse(table("Users")).success).toBe(false);
    expect(zod).toContain('"key": z.string().regex(new RegExp("^[a-z]+$")).refine(');
  });

  it("throws on a guard or a refinement shape it does not understand", () => {
    const emit = (allOf: unknown[]) =>
      emitZod({
        defs: { TableData: { type: "object" }, BlockDescriptor: blockDef(allOf) },
        typesModule: "./types.js",
      });
    // not at the top level of then.
    expect(() =>
      emit([{ if: bind.if, then: { not: { properties: { key: { const: "page" } } } } }]),
    ).toThrow(/then has unsupported keyword\(s\) not/);
    // two guards on the same branch.
    const guardedData = { ...guarded, then: { properties: { data: { pattern: "^a$" } } } };
    expect(() => emit([guarded, guardedData])).toThrow(/only one guarded item per branch/);
    // a guard on two properties.
    const twoProps = structuredClone(guarded);
    (twoProps.if.not.properties as Record<string, unknown>).data = { const: 1 };
    twoProps.if.not.required.push("data");
    expect(() => emit([twoProps])).toThrow(/exactly one property per level/);
    // a guard without required.
    const loose = structuredClone(guarded);
    loose.if.not.required = [];
    expect(() => emit([loose])).toThrow(/must list exactly "meta" in required/);
    // a guarded then that replaces a property.
    expect(() =>
      emit([{ if: guarded.if, then: { properties: { data: { $ref: "#/$defs/TableData" } } } }]),
    ).toThrow(/a guarded then may only refine properties/);
    // a property not that is not an enum.
    expect(() =>
      emit([{ if: bind.if, then: { properties: { key: { not: { const: "page" } } } } }]),
    ).toThrow(/a property not must be \{enum: \[strings\]\}/);
    // a refinement on a property that is not a plain string.
    expect(() =>
      emit([{ if: bind.if, then: { properties: { data: { pattern: "^a$" } } } }]),
    ).toThrow(/refined property "data" must be a plain string/);
  });

  it("throws on a then property that mixes pattern with another keyword", () => {
    const emit = (allOf: unknown[]) =>
      emitZod({
        defs: { TableData: { type: "object" }, BlockDescriptor: blockDef(allOf) },
        typesModule: "./types.js",
      });
    expect(() =>
      emit([{ if: bind.if, then: { properties: { key: { pattern: "^a$", minLength: 2 } } } }]),
    ).toThrow(/only pattern and not, got minLength/);
    expect(() =>
      emit([{ if: guarded.if, then: { properties: { key: { pattern: "^a$", minLength: 2 } } } }]),
    ).toThrow(/only pattern and not, got minLength/);
    // Annotations next to pattern stay a refinement.
    expect(() =>
      emit([
        bind,
        {
          if: bind.if,
          then: { properties: { key: { pattern: "^a$", description: "d", "x-note": 1 } } },
        },
      ]),
    ).not.toThrow();
  });

  describe("refuses then and if shapes it cannot translate", () => {
    const emit = (allOf: unknown[]) =>
      emitZod({
        defs: { TableData: { type: "object" }, BlockDescriptor: blockDef(allOf) },
        typesModule: "./types.js",
      });
    const thenKey = (key: unknown) => [{ if: bind.if, then: { properties: { key } } }];

    it("an empty then property", () => {
      expect(() => emit(thenKey({}))).toThrow(/cannot be empty or annotation-only/);
    });

    it("an annotation-only then property", () => {
      expect(() => emit(thenKey({ description: "d", "x-note": 1 }))).toThrow(
        /cannot be empty or annotation-only/,
      );
    });

    it("a typed replacement with a not enum", () => {
      expect(() => emit(thenKey({ type: "string", not: { enum: ["page"] } }))).toThrow(
        /either a bare \{\$ref\} or only pattern and not, got type/,
      );
    });

    it("an enum replacement with a pattern", () => {
      expect(() => emit(thenKey({ enum: ["a"], pattern: "^a$" }))).toThrow(/got enum/);
    });

    it("a typed replacement with a format", () => {
      expect(() => emit(thenKey({ type: "string", format: "uri" }))).toThrow(/got type, format/);
    });

    it("a replacement whose type conflicts with the base", () => {
      expect(() => emit(thenKey({ type: "integer" }))).toThrow(/got type/);
    });

    it("a $ref replacement with siblings", () => {
      // The emitter lifts $ref siblings into an allOf first; either way it throws.
      expect(() =>
        emit([
          {
            if: bind.if,
            then: { properties: { data: { $ref: "#/$defs/TableData", minProperties: 1 } } },
          },
        ]),
      ).toThrow(/then\.data: a then property is either a bare \{\$ref\}/);
    });

    it("a $ref replacement of a property the base does not have", () => {
      expect(() =>
        emit([{ if: bind.if, then: { properties: { extra: { $ref: "#/$defs/TableData" } } } }]),
      ).toThrow(/may only replace a base property/);
    });

    it("a guard whose required lists more than its property", () => {
      const wide = structuredClone(guarded);
      wide.if.not.properties.meta.required = ["clientSide", "x"];
      expect(() => emit([wide])).toThrow(/must list exactly "clientSide" in required/);
    });

    it("an if.required beyond the discriminator", () => {
      expect(() => emit([{ ...bind, if: { ...bind.if, required: ["type", "x"] } }])).toThrow(
        /if\.required may only list the discriminator "type"/,
      );
    });

    it("an if.required without the discriminator when the base does not require it", () => {
      const loose = (allOf: unknown[]) =>
        emitZod({
          defs: {
            TableData: { type: "object" },
            BlockDescriptor: { ...blockDef(allOf), required: ["key", "data"] },
          },
          typesModule: "./types.js",
        });
      const noReq = { ...bind, if: { properties: bind.if.properties } };
      const emptyReq = { ...bind, if: { properties: bind.if.properties, required: [] } };
      expect(() => loose([noReq])).toThrow(/if\.required must list "type" unless the base/);
      expect(() => loose([emptyReq])).toThrow(/if\.required must list "type" unless the base/);
      expect(() => loose([bind])).not.toThrow();
    });

    it("two items for the same value that replace the same property", () => {
      expect(() => emit([bind, bind])).toThrow(
        /two items for "dense_table" touch the same property "data"/,
      );
    });

    it("two items for the same value that replace and refine the same property", () => {
      const replaceKey = {
        if: bind.if,
        then: { properties: { key: { $ref: "#/$defs/TableData" } } },
      };
      expect(() => emit([replaceKey, guarded])).toThrow(
        /two items for "dense_table" touch the same property "key"/,
      );
    });

    it("a then.required", () => {
      expect(() => emit([{ ...bind, then: { ...bind.then, required: ["data"] } }])).toThrow(
        /then\.required is not supported/,
      );
    });

    it("a base discriminator without type string", () => {
      const untyped = blockDef([bind]);
      untyped.properties.type = {} as { type: string };
      expect(() =>
        emitZod({
          defs: { TableData: { type: "object" }, BlockDescriptor: untyped },
          typesModule: "./types.js",
        }),
      ).toThrow(/BlockDescriptor\.type: the base discriminator must be a free string/);
    });

    it("still accepts the mirrored shapes (bare $ref and constraint-only)", () => {
      expect(() => emit([bind, guarded])).not.toThrow();
      expect(() => emit([{ ...bind, if: { properties: bind.if.properties } }])).not.toThrow();
    });
  });

  it("throws on a guard const that is an object or an array", () => {
    const emit = (allOf: unknown[]) =>
      emitZod({
        defs: { TableData: { type: "object" }, BlockDescriptor: blockDef(allOf) },
        typesModule: "./types.js",
      });
    for (const value of [{ on: true }, [true]]) {
      const bad = structuredClone(guarded);
      (bad.if.not.properties.meta.properties.clientSide as { const: unknown }).const = value;
      expect(() => emit([bad])).toThrow(
        /the guard const must be a string, number, boolean or null/,
      );
    }
    for (const value of ["yes", 1, false, null]) {
      const ok = structuredClone(guarded);
      (ok.if.not.properties.meta.properties.clientSide as { const: unknown }).const = value;
      expect(() => emit([ok])).not.toThrow();
    }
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
