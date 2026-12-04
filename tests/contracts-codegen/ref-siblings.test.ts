import { describe, expect, it } from "vitest";

import { emitZod, liftRefSiblings } from "../../packages/contracts-codegen/lib/index.mjs";

const base = {
  type: "object",
  properties: { label: { type: "string" } },
  required: ["label"],
};

const hints = {
  min: { type: "string" },
  max: { type: "string" },
  step: { type: "number" },
};

describe("liftRefSiblings", () => {
  it("lifts validation siblings of a $ref into an allOf, and types them as an object", () => {
    expect(
      liftRefSiblings({ $ref: "#/$defs/Base", properties: hints, description: "Date props." }),
    ).toEqual({
      description: "Date props.",
      allOf: [{ $ref: "#/$defs/Base" }, { type: "object", properties: hints }],
    });
  });

  it("leaves a $ref with only annotations beside it as it is", () => {
    const node = { $ref: "#/$defs/Base", description: "Base props.", "x-enum-policy": "open" };
    expect(liftRefSiblings(node)).toEqual(node);
  });

  it("rewrites a nested $ref and does not modify its input", () => {
    const input = {
      oneOf: [{ properties: { props: { $ref: "#/$defs/Base", properties: hints } } }],
    };
    const before = structuredClone(input);
    const out = liftRefSiblings(input) as typeof input;
    expect(input).toEqual(before);
    expect(out.oneOf[0].properties.props).toEqual({
      allOf: [{ $ref: "#/$defs/Base" }, { type: "object", properties: hints }],
    });
  });

  it("keeps identifiers, embedded defs and format on the outer node", () => {
    const node = {
      $ref: "#/$defs/Base",
      $id: "https://example.test/a",
      $anchor: "a",
      $dynamicAnchor: "b",
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $defs: { Other: { type: "string" } },
      format: "date",
    };
    expect(liftRefSiblings(node)).toEqual(node);
  });

  it("refuses a $ref with an allOf beside it", () => {
    expect(() => liftRefSiblings({ $ref: "#/$defs/Base", allOf: [{}] })).toThrow(/allOf/);
  });
});

describe("emitZod with a $ref and sibling properties", () => {
  const emit = (props: unknown) =>
    emitZod({
      defs: { Base: base, Field: { type: "object", properties: { props } } },
      typesModule: "./types.js",
    }).body;

  it("emits the intersection of the base and the sibling properties", () => {
    const body = emit({ $ref: "#/$defs/Base", properties: hints });
    expect(body).toMatch(
      /"props": z\.intersection\(BaseSchema, z\.object\(\{[\s\S]*"min": z\.string\(\)\.optional\(\)/,
    );
    expect(body).toContain('"step": z.number().optional()');
  });

  it("emits a bare $ref exactly as before", () => {
    expect(emit({ $ref: "#/$defs/Base" })).toContain('"props": BaseSchema.optional()');
    expect(emit({ $ref: "#/$defs/Base", description: "Base props." })).toContain(
      '"props": BaseSchema.optional()',
    );
  });
});

describe("emitZod exclusive bounds", () => {
  it("emits gt for exclusiveMinimum and lt for exclusiveMaximum", () => {
    const { body } = emitZod({
      defs: { Step: { type: "number", exclusiveMinimum: 0, exclusiveMaximum: 10 } },
      typesModule: "./types.js",
    });
    expect(body).toContain("z.number().gt(0).lt(10)");
  });
});
