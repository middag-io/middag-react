import type { TFunction } from "i18next";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildFormSchema } from "@/base/form/form-schema-builder";
import type { FormSchemaNode } from "@/contracts/block-data";

// The builder only uses `t` to label error messages; the key itself is enough
// to assert success/failure, so an identity stub keeps the tests deterministic.
const t = ((key: string) => key) as unknown as TFunction;

function buildShape(schema: FormSchemaNode[], values: Record<string, unknown> = {}) {
  return buildFormSchema(schema, values, t);
}

describe("buildFormSchema", () => {
  it("enforces a basic required text field and accepts optional empty strings", () => {
    const required = buildShape([
      { kind: "field", key: "name", component: "text", props: { label: "Name", required: true } },
    ]);
    expect(required.safeParse({ name: "" }).success).toBe(false);
    expect(required.safeParse({ name: "Ada" }).success).toBe(true);

    const optional = buildShape([
      { kind: "field", key: "name", component: "text", props: { label: "Name" } },
    ]);
    expect(optional.safeParse({ name: "" }).success).toBe(true);
  });

  it("tests a validation pattern against the whole value", () => {
    const field = (pattern: string) =>
      buildShape([
        {
          kind: "field",
          key: "code",
          component: "text",
          props: { label: "Code", validation: { pattern } },
        },
      ]);

    const coupon = field("[A-Z0-9]{8}");
    expect(coupon.safeParse({ code: "ABCDEFGH" }).success).toBe(true);
    expect(coupon.safeParse({ code: "xxABCDEFGH12" }).success).toBe(false);

    // An already anchored pattern keeps its meaning.
    const anchored = field("^a+$");
    expect(anchored.safeParse({ code: "aaa" }).success).toBe(true);
    expect(anchored.safeParse({ code: "baaa" }).success).toBe(false);

    // An alternation matches one whole branch, not a part of the value.
    const either = field("a|b");
    expect(either.safeParse({ code: "a" }).success).toBe(true);
    expect(either.safeParse({ code: "ab" }).success).toBe(false);
  });

  it("applies requiredWhen only when the controlling field matches", () => {
    const nodes: FormSchemaNode[] = [
      { kind: "field", key: "type", component: "text", props: { label: "Type" } },
      {
        kind: "field",
        key: "reason",
        component: "text",
        props: {
          label: "Reason",
          requiredWhen: { field: "type", operator: "equals", value: "other" },
        },
      },
    ];

    const matched = buildShape(nodes, { type: "other" });
    expect(matched.safeParse({ type: "other", reason: "" }).success).toBe(false);
    expect(matched.safeParse({ type: "other", reason: "broken" }).success).toBe(true);

    const unmatched = buildShape(nodes, { type: "standard" });
    expect(unmatched.safeParse({ type: "standard", reason: "" }).success).toBe(true);
  });

  it("treats int/float as nullable when optional and rejects null when required", () => {
    const optional = buildShape([
      { kind: "field", key: "age", component: "int", props: { label: "Age" } },
      { kind: "field", key: "ratio", component: "float", props: { label: "Ratio" } },
    ]);
    expect(optional.safeParse({ age: null, ratio: null }).success).toBe(true);
    expect(optional.safeParse({ age: 30, ratio: 1.5 }).success).toBe(true);
    // Empty string is neither a number nor null — the default-typing fix
    // means optional numerics arrive as null, never "".
    expect(optional.safeParse({ age: "", ratio: null }).success).toBe(false);

    const required = buildShape([
      { kind: "field", key: "age", component: "int", props: { label: "Age", required: true } },
    ]);
    expect(required.safeParse({ age: null }).success).toBe(false);
    expect(required.safeParse({ age: 42 }).success).toBe(true);
  });

  it("validates checkbox/switch as booleans", () => {
    const schema = buildShape([
      { kind: "field", key: "agree", component: "checkbox", props: { label: "Agree" } },
      { kind: "field", key: "active", component: "switch", props: { label: "Active" } },
    ]);
    expect(schema.safeParse({ agree: true, active: false }).success).toBe(true);
    expect(schema.safeParse({ agree: "yes", active: false }).success).toBe(false);
  });

  it("validates multiselect/tags as string arrays and enforces required minimum", () => {
    const optional = buildShape([
      { kind: "field", key: "roles", component: "multiselect", props: { label: "Roles" } },
      { kind: "field", key: "tags", component: "tags", props: { label: "Tags" } },
    ]);
    expect(optional.safeParse({ roles: [], tags: [] }).success).toBe(true);
    expect(optional.safeParse({ roles: ["admin"], tags: ["urgent"] }).success).toBe(true);

    const required = buildShape([
      {
        kind: "field",
        key: "roles",
        component: "multiselect",
        props: { label: "Roles", required: true },
      },
    ]);
    expect(required.safeParse({ roles: [] }).success).toBe(false);
    expect(required.safeParse({ roles: ["admin"] }).success).toBe(true);
  });

  it("omits invisible fields from the schema so their rules are not enforced", () => {
    const nodes: FormSchemaNode[] = [
      { kind: "field", key: "plan", component: "text", props: { label: "Plan" } },
      {
        kind: "field",
        key: "seats",
        component: "int",
        props: {
          label: "Seats",
          required: true,
          visibleWhen: { field: "plan", operator: "equals", value: "team" },
        },
      },
    ];

    const hidden = buildShape(nodes, { plan: "solo" });
    expect(Object.keys(hidden.shape)).not.toContain("seats");
    expect(hidden.safeParse({ plan: "solo" }).success).toBe(true);

    const visible = buildShape(nodes, { plan: "team" });
    expect(Object.keys(visible.shape)).toContain("seats");
    expect(visible.safeParse({ plan: "team", seats: null }).success).toBe(false);
  });

  // Document validation is lazily imported (validator.js stays out of the form
  // chunk), so the refine is async and must be parsed with safeParseAsync.
  it("rejects an invalid document via the lazily-loaded validator", async () => {
    const schema = buildShape([
      {
        kind: "field",
        key: "doc",
        component: "document",
        props: { label: "Doc", required: true, documentType: "pt-BR", documentScope: "person" },
      },
    ]);
    const result = await schema.safeParseAsync({ doc: "123" });
    expect(result.success).toBe(false);
  });

  it("accepts a generic document and an optional empty document", async () => {
    const required = buildShape([
      { kind: "field", key: "doc", component: "document", props: { label: "Doc", required: true } },
    ]);
    expect((await required.safeParseAsync({ doc: "ABC123" })).success).toBe(true);
    expect((await required.safeParseAsync({ doc: "" })).success).toBe(false);

    const optional = buildShape([
      { kind: "field", key: "doc", component: "document", props: { label: "Doc" } },
    ]);
    expect((await optional.safeParseAsync({ doc: "" })).success).toBe(true);
  });

  it("suppresses required when disabledWhen makes the field unfillable", () => {
    const nodes: FormSchemaNode[] = [
      { kind: "field", key: "mode", component: "text", props: { label: "Mode" } },
      {
        kind: "field",
        key: "note",
        component: "text",
        props: {
          label: "Note",
          required: true,
          disabledWhen: { field: "mode", operator: "equals", value: "auto" },
        },
      },
    ];

    const disabled = buildShape(nodes, { mode: "auto" });
    expect(disabled.safeParse({ mode: "auto", note: "" }).success).toBe(true);

    const enabled = buildShape(nodes, { mode: "manual" });
    expect(enabled.safeParse({ mode: "manual", note: "" }).success).toBe(false);
  });

  it("checks time as 'HH:mm' (or 'HH:mm:ss'), required or optionally empty", () => {
    const optional = buildShape([
      { kind: "field", key: "at", component: "time", props: { label: "At" } },
    ]);
    for (const at of ["", "00:00", "09:30", "23:59", "14:30:15"]) {
      expect(optional.safeParse({ at }).success, at).toBe(true);
    }
    for (const at of ["24:00", "9:30", "12:60", "12:30:60", "noon", "12h30"]) {
      const result = optional.safeParse({ at });
      expect(result.success, at).toBe(false);
      expect(result.error?.issues[0].message).toBe("middag.ui.validation.time");
    }

    const required = buildShape([
      { kind: "field", key: "at", component: "time", props: { label: "At", required: true } },
    ]);
    const empty = required.safeParse({ at: "" });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues[0].message).toBe("middag.ui.validation.required");
    expect(required.safeParse({ at: "08:00" }).success).toBe(true);
  });

  it("requires an autocomplete choice only when required", () => {
    const options = [{ value: "a", label: "A" }];
    const required = buildShape([
      {
        kind: "field",
        key: "pick",
        component: "autocomplete",
        props: { label: "Pick", required: true, options },
      },
    ]);
    expect(required.safeParse({ pick: "" }).success).toBe(false);
    expect(required.safeParse({ pick: "a" }).success).toBe(true);

    const optional = buildShape([
      { kind: "field", key: "pick", component: "autocomplete", props: { label: "Pick", options } },
    ]);
    expect(optional.safeParse({ pick: "" }).success).toBe(true);
  });

  it("checks duration as whole seconds >= 0, nullable when optional", () => {
    const optional = buildShape([
      { kind: "field", key: "len", component: "duration", props: { label: "Length" } },
    ]);
    expect(optional.safeParse({ len: null }).success).toBe(true);
    expect(optional.safeParse({ len: 0 }).success).toBe(true);
    expect(optional.safeParse({ len: 3600 }).success).toBe(true);
    expect(optional.safeParse({ len: -60 }).success).toBe(false);
    expect(optional.safeParse({ len: 1.5 }).success).toBe(false);
    expect(optional.safeParse({ len: "" }).success).toBe(false);

    const required = buildShape([
      {
        kind: "field",
        key: "len",
        component: "duration",
        props: { label: "Length", required: true },
      },
    ]);
    const empty = required.safeParse({ len: null });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues[0].message).toBe("middag.ui.validation.required");
    expect(required.safeParse({ len: 60 }).success).toBe(true);
  });

  it("checks richtext required and length rules on the visible text", () => {
    const required = buildShape([
      {
        kind: "field",
        key: "body",
        component: "richtext",
        props: { label: "Body", required: true },
      },
    ]);
    for (const body of ["", "<p></p>", "<p> </p>", "<p><br></p>", "   "]) {
      expect(required.safeParse({ body }).success, body).toBe(false);
    }
    expect(required.safeParse({ body: "<p>Hi</p>" }).success).toBe(true);
    expect(required.safeParse({ body: "plain text" }).success).toBe(true);

    const optional = buildShape([
      { kind: "field", key: "body", component: "richtext", props: { label: "Body" } },
    ]);
    expect(optional.safeParse({ body: "" }).success).toBe(true);

    const bounded = buildShape([
      {
        kind: "field",
        key: "body",
        component: "richtext",
        props: { label: "Body", validation: { minLength: 3, maxLength: 5 } },
      },
    ]);
    // Markup does not count: "<p><strong>ab</strong></p>" is 2 visible characters.
    expect(bounded.safeParse({ body: "<p><strong>ab</strong></p>" }).success).toBe(false);
    expect(bounded.safeParse({ body: '<p><a href="https://x.example">abc</a></p>' }).success).toBe(
      true,
    );
    const long = bounded.safeParse({ body: "<p>abcdef</p>" });
    expect(long.success).toBe(false);
    expect(long.error?.issues[0].message).toBe("middag.ui.validation.max_length");
    expect(bounded.safeParse({ body: "" }).success).toBe(true);
  });

  it("accepts optional time, duration, richtext and autocomplete fields left out or null", () => {
    const nodes: FormSchemaNode[] = [
      { kind: "field", key: "t", component: "time", props: { label: "T" } },
      { kind: "field", key: "d", component: "duration", props: { label: "D" } },
      { kind: "field", key: "r", component: "richtext", props: { label: "R" } },
      { kind: "field", key: "a", component: "autocomplete", props: { label: "A", options: [] } },
    ];
    const schema = buildShape(nodes);
    const missing = schema.safeParse({});
    expect(missing.success).toBe(true);
    expect(missing.data).toEqual({ t: "", d: null, r: "", a: "" });
    const nulls = schema.safeParse({ t: null, d: null, r: null, a: null });
    expect(nulls.success).toBe(true);
    expect(nulls.data).toEqual({ t: "", d: null, r: "", a: "" });
  });

  it("asks for required time, duration, richtext and autocomplete fields left out or null", () => {
    const nodes: FormSchemaNode[] = [
      { kind: "field", key: "t", component: "time", props: { label: "T", required: true } },
      { kind: "field", key: "d", component: "duration", props: { label: "D", required: true } },
      { kind: "field", key: "r", component: "richtext", props: { label: "R", required: true } },
      {
        kind: "field",
        key: "a",
        component: "autocomplete",
        props: { label: "A", options: [], required: true },
      },
    ];
    const schema = buildShape(nodes);
    for (const values of [{}, { t: null, d: null, r: null, a: null }]) {
      const result = schema.safeParse(values);
      expect(result.success).toBe(false);
      const byKey: Record<string, string> = {};
      for (const issue of result.error?.issues ?? []) {
        byKey[String(issue.path[0])] ??= issue.message;
      }
      expect(byKey).toEqual({
        t: "middag.ui.validation.required",
        d: "middag.ui.validation.required",
        r: "middag.ui.validation.required",
        a: "middag.ui.validation.required",
      });
    }
  });

  it("reads a numeric string duration as its number", () => {
    const schema = buildShape([
      { kind: "field", key: "len", component: "duration", props: { label: "L", required: true } },
    ]);
    const result = schema.safeParse({ len: "7200" });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ len: 7200 });
    expect(schema.safeParse({ len: "1.5" }).success).toBe(false);
    expect(schema.safeParse({ len: "two hours" }).success).toBe(false);
  });
});

describe("the characters of a text, as the server reads them", () => {
  const accepts = (
    validation: { pattern?: string; minLength?: number; maxLength?: number },
    value: string,
    component: "text" | "richtext" = "text",
  ) =>
    buildShape([
      { kind: "field", key: "f", component, props: { label: "F", validation } },
    ] as FormSchemaNode[]).safeParse({ f: value }).success;
  const emoji = (count: number) => "\u{1F600}".repeat(count);
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["\\p{L}+", "João", true],
    ["\\p{L}+", "João 2", false],
    ["\\p{L}+", "p{L}", false],
    ["\\u{1F600}", emoji(1), true],
    [".", emoji(1), true],
    [".", "\u{1F44D}\u{1F3FD}", false],
    ["[\u{1F600}\u{1F601}]", emoji(1), true],
    // The server refuses it when the field is built.
    ["[(]", "x", true],
  ])("the pattern %s over %s", (pattern, value, expected) => {
    expect(accepts({ pattern }, value)).toBe(expected);
  });

  it("lets a pattern pass where the browser has no v flag, and does not break", () => {
    const Native = RegExp;
    vi.stubGlobal("RegExp", function (pattern: string, flags = "") {
      if (flags.includes("v")) throw new SyntaxError("Invalid flags");
      return new Native(pattern, flags);
    });
    expect(accepts({ pattern: "[a-z]+" }, "123")).toBe(true);
    expect(accepts({ pattern: "[a-z]+", maxLength: 2 }, "123")).toBe(false);
  });

  it.each(["text", "richtext"] as const)("counts codes in a %s", (component) => {
    const of = (text: string) => (component === "text" ? text : `<p>${text}</p>`);
    const most = (text: string, maxLength: number) => accepts({ maxLength }, of(text), component);
    const least = (text: string, minLength: number) => accepts({ minLength }, of(text), component);
    expect(most(emoji(10), 15)).toBe(true);
    expect(least(emoji(1), 2)).toBe(false);
    for (const one of ["a", emoji(1)]) {
      expect([2, 3, 4].map((n) => most(one.repeat(n), 3))).toEqual([true, true, false]);
      expect([2, 3, 4].map((n) => least(one.repeat(n), 3))).toEqual([false, true, true]);
    }
    // Neither side counts what the eye sees here: a letter, and its tilde apart.
    expect([most("a\u0303", 1), most("a\u0303", 2)]).toEqual([false, true]);
  });

  it("counts a line break as one", () => {
    expect([accepts({ maxLength: 2 }, "a\nb"), accepts({ maxLength: 3 }, "a\nb")]).toEqual([
      false,
      true,
    ]);
  });
});
