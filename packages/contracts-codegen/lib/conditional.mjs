/**
 * Conditional `allOf` support shared by the zod and the TypeScript emitters.
 *
 * A node may carry sibling `type`/`properties` next to an `allOf` of items
 * shaped as
 *
 *   { "if": { "properties": { "<disc>": { "const": V } } [, "required": [...]] },
 *     "then": { "properties": {...} [, "required": [...]] } }
 *
 * on one common discriminator. That is a discriminated union: one branch per
 * `V` (the base node with the `then` properties merged in and `<disc>` fixed to
 * `V`) plus a fallback branch for every other value of the discriminator (the
 * base node untouched). Any other `if`/`then`/`else` shape throws, so a future
 * shape is noticed instead of silently losing validation. `if.required` may
 * only name the discriminator, and must name it unless the base node requires
 * it; the base discriminator must be `type: "string"`; `then.required` is not
 * supported; two items with the same `V` may not touch the same property.
 *
 * Inside a `then`, a property is one of two shapes (an allowlist; anything
 * else throws): a bare `{$ref}` (plus annotations) that replaces a property of
 * the base node, or the constraint-only shape below.
 *
 * A `then` property may also be constraint-only (`pattern` and/or
 * `not: {enum: [...]}`, plus annotations): it refines the base property (a
 * plain string) instead of replacing it. An `if` may carry one `not` guard next
 * to the discriminator, a chain of `properties`/`required` ending in a `const`
 * (`{properties: {meta: {properties: {clientSide: {const: true}}, required:
 * ["clientSide"]}}, required: ["meta"]}`); its `then` may only hold
 * constraint-only properties, which apply to the branch unless the guard
 * matches; each level of the guard lists exactly its one property in
 * `required`. They are carried on the branch node under {@link GUARDED}; the
 * TypeScript emitter drops them (a pattern is not a type).
 *
 * Plain `allOf` items (no `if`) are returned apart so the caller can intersect.
 */

/** Marker on a discriminator node: a string that is none of the listed values. */
export const NOT_IN = "x-codegen-not-in";

/**
 * Marker on a branch node: refinements that apply unless a guard matches,
 * `[{ guard: { path: string[], value }, checks: { <prop>: { pattern?, notIn? } } }]`.
 */
export const GUARDED = "x-codegen-guarded";

const ANNOTATIONS = ["description", "title", "$comment"];
const isAnnotation = (k) => ANNOTATIONS.includes(k) || k.startsWith("x-");

const where = (path) => (path.length ? path.join(".") : "(root)");

const fail = (path, why) => {
  throw new Error(`contracts-codegen: unsupported if/then at ${where(path)}: ${why}`);
};

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Whether a node has at least one `allOf` item with a conditional keyword. */
export function hasConditional(node) {
  return (
    isObject(node) &&
    Array.isArray(node.allOf) &&
    node.allOf.some((s) => isObject(s) && ("if" in s || "then" in s || "else" in s))
  );
}

function parseItem(item, path) {
  const extra = Object.keys(item).filter(
    (k) =>
      !["if", "then"].includes(k) &&
      !["description", "title", "$comment"].includes(k) &&
      !k.startsWith("x-"),
  );
  if (extra.length) fail(path, `unexpected keyword(s) ${extra.join(", ")} next to if/then`);
  if (!isObject(item.if) || !isObject(item.then)) fail(path, "needs both an if and a then object");

  const cond = item.if;
  const condExtra = Object.keys(cond).filter(
    (k) => !["properties", "required", "not", ...ANNOTATIONS].includes(k),
  );
  if (condExtra.length) fail(path, `if has unsupported keyword(s) ${condExtra.join(", ")}`);
  const discs = Object.keys(cond.properties ?? {});
  if (discs.length !== 1) fail(path, "if must constrain exactly one property");
  const disc = discs[0];
  if (
    cond.required !== undefined &&
    (!Array.isArray(cond.required) || cond.required.some((r) => r !== disc))
  ) {
    fail(path, `if.required may only list the discriminator "${disc}"`);
  }
  const sub = cond.properties[disc];
  if (!isObject(sub) || !("const" in sub) || Object.keys(sub).some((k) => k !== "const")) {
    fail(path, `if must be {properties:{${disc}:{const: V}}}`);
  }
  if (typeof sub.const !== "string") fail(path, "the discriminator const must be a string");

  const then = item.then;
  const thenExtra = Object.keys(then).filter(
    (k) => !["properties", "required", "description", "title", "$comment"].includes(k),
  );
  if (thenExtra.length) fail(path, `then has unsupported keyword(s) ${thenExtra.join(", ")}`);
  if ("required" in then) fail(path, "then.required is not supported");
  if (then.properties !== undefined && !isObject(then.properties)) {
    fail(path, "then.properties must be an object");
  }
  const properties = {};
  const refine = {};
  for (const [key, schema] of Object.entries(then.properties ?? {})) {
    const constraint = parseThenProperty(schema, [...path, "then", key]);
    if (constraint) refine[key] = constraint;
    else properties[key] = schema;
  }
  const guard = "not" in cond ? parseGuard(cond.not, [...path, "if", "not"]) : null;
  if (guard && (Object.keys(properties).length || (then.required ?? []).length)) {
    fail(path, "a guarded then may only refine properties (pattern, not enum)");
  }
  if (guard && !Object.keys(refine).length) fail(path, "a guarded then refines no property");
  return {
    disc,
    value: sub.const,
    properties,
    refine,
    guard,
    required: then.required ?? [],
    ifRequiresDisc: Array.isArray(cond.required) && cond.required.includes(disc),
  };
}

/**
 * A `then` property, by allowlist: a bare `{$ref: "#/$defs/X"}` with
 * annotations replaces the base property (returns null); the constraint-only
 * shape, `pattern` and/or `not: {enum: [strings]}` with annotations, refines it
 * (returns `{ pattern?, notIn? }`). Anything else throws: an empty or
 * annotation-only schema, a `type`/`const`/`enum`, or a `$ref` with siblings,
 * whose translation would drop or loosen a producer rule.
 */
function parseThenProperty(schema, path) {
  if (!isObject(schema)) fail(path, "a then property must be a schema object");
  const keys = Object.keys(schema).filter((k) => !isAnnotation(k));
  if (!keys.length) fail(path, "a then property cannot be empty or annotation-only");
  if (keys.includes("$ref")) {
    if (keys.length !== 1 || typeof schema.$ref !== "string") {
      fail(path, `a replacing then property must be a bare {$ref}, got ${keys.join(", ")}`);
    }
    return null;
  }
  const extra = keys.filter((k) => k !== "pattern" && k !== "not");
  if (extra.length) {
    fail(
      path,
      `a then property is either a bare {$ref} or only pattern and not, got ${extra.join(", ")}`,
    );
  }
  const out = {};
  if ("pattern" in schema) {
    if (typeof schema.pattern !== "string") fail(path, "pattern must be a string");
    out.pattern = schema.pattern;
  }
  if ("not" in schema) {
    const not = schema.not;
    const notExtra = isObject(not) ? Object.keys(not).filter((k) => !isAnnotation(k)) : [];
    if (
      !isObject(not) ||
      notExtra.length !== 1 ||
      notExtra[0] !== "enum" ||
      !Array.isArray(not.enum) ||
      !not.enum.length ||
      !not.enum.every((e) => typeof e === "string")
    ) {
      fail(path, "a property not must be {enum: [strings]}");
    }
    out.notIn = [...not.enum];
  }
  return out;
}

/**
 * The `not` guard of an `if`: one property per level, each listed in
 * `required`, ending in `{const: V}` with a scalar V (string, number, boolean
 * or null). Returns `{ path, value }`.
 */
function parseGuard(not, path) {
  const steps = [];
  let node = not;
  for (;;) {
    if (!isObject(node)) fail(path, "the guard must be an object");
    if ("const" in node) {
      if (Object.keys(node).some((k) => k !== "const" && !isAnnotation(k)) || !steps.length) {
        fail(path, "the guard must be {properties: {P: ... {const: V}}, required: [P]}");
      }
      const v = node.const;
      if (v !== null && !["string", "number", "boolean"].includes(typeof v)) {
        fail(path, "the guard const must be a string, number, boolean or null");
      }
      return { path: steps, value: node.const };
    }
    const extra = Object.keys(node).filter(
      (k) => k !== "properties" && k !== "required" && !isAnnotation(k),
    );
    if (extra.length) fail(path, `the guard has unsupported keyword(s) ${extra.join(", ")}`);
    const keys = Object.keys(node.properties ?? {});
    if (keys.length !== 1) fail(path, "the guard must constrain exactly one property per level");
    if (
      !Array.isArray(node.required) ||
      node.required.length !== 1 ||
      node.required[0] !== keys[0]
    ) {
      fail(path, `the guard must list exactly "${keys[0]}" in required`);
    }
    steps.push(keys[0]);
    node = node.properties[keys[0]];
  }
}

/**
 * Split a node with a conditional `allOf` into its parts.
 * @returns {{ rest: object, plain: object[], disc: string, branches: {value: string, node: object}[], fallback: object }}
 *   `rest` is the node without `allOf`; `branches` and `fallback` are complete
 *   nodes (rest + overrides) ready to be emitted as objects.
 */
export function splitConditional(node, path) {
  const { allOf, ...rest } = node;
  const plain = [];
  const items = [];
  for (const [i, item] of allOf.entries()) {
    const at = [...path, `allOf[${i}]`];
    if (isObject(item) && ("if" in item || "then" in item || "else" in item)) {
      if ("else" in item) fail(at, "else is not supported");
      items.push(parseItem(item, at));
    } else {
      plain.push(item);
    }
  }
  const disc = items[0].disc;
  if (items.some((it) => it.disc !== disc)) {
    fail(path, "every allOf item must discriminate on the same property");
  }
  const baseProps = rest.properties ?? {};
  if (!isObject(baseProps[disc])) fail(path, `discriminator "${disc}" is not a sibling property`);
  const d = baseProps[disc];
  const notFree = ["enum", "const", "$ref", "anyOf", "oneOf", "allOf"].filter((k) => k in d);
  if (notFree.length || d.type !== "string") {
    fail(
      [...path, disc],
      `the base discriminator must be a free string (type "string" with no enum, const, $ref or union), got ${
        notFree.length ? notFree.join("/") : `type ${JSON.stringify(d.type)}`
      }`,
    );
  }

  // Without the discriminator in if.required, an instance lacking it matches
  // every if; the base node must then require it so no such instance exists.
  if (!(rest.required ?? []).includes(disc)) {
    for (const [i, it] of items.entries()) {
      if (!it.ifRequiresDisc) {
        fail(
          [...path, `allOf[${i}]`],
          `if.required must list "${disc}" unless the base node requires it`,
        );
      }
    }
  }

  const byValue = new Map();
  for (const [i, it] of items.entries()) {
    const cur = byValue.get(it.value) ?? {
      properties: {},
      required: [],
      refine: [],
      guarded: [],
      touched: new Set(),
    };
    for (const key of [...Object.keys(it.properties), ...Object.keys(it.refine)]) {
      if (cur.touched.has(key)) {
        fail(
          [...path, `allOf[${i}]`],
          `two items for "${it.value}" touch the same property "${key}"`,
        );
      }
      cur.touched.add(key);
    }
    Object.assign(cur.properties, it.properties);
    cur.required.push(...it.required);
    if (it.guard) {
      if (cur.guarded.length) {
        fail([...path, `allOf[${i}]`], `only one guarded item per branch ("${it.value}")`);
      }
      cur.guarded.push({ guard: it.guard, checks: it.refine });
    } else if (Object.keys(it.refine).length) {
      cur.refine.push(it.refine);
    }
    byValue.set(it.value, cur);
  }
  const stringProp = (props, key, at) => {
    const p = props[key];
    if (key === disc) fail(at, "a refinement cannot target the discriminator");
    if (!isObject(p) || p.type !== "string" || "pattern" in p || NOT_IN in p) {
      fail(at, `refined property "${key}" must be a plain string (type "string", no pattern)`);
    }
  };
  for (const [value, over] of byValue) {
    for (const key of Object.keys(over.properties)) {
      if (key === disc || !isObject(baseProps[key])) {
        fail(
          [...path, key],
          `the "${value}" branch may only replace a base property other than the discriminator`,
        );
      }
    }
  }
  const branches = [...byValue].map(([value, over]) => {
    const properties = { ...baseProps, ...over.properties, [disc]: { const: value } };
    for (const refine of over.refine) {
      for (const [key, c] of Object.entries(refine)) {
        stringProp(properties, key, [...path, key]);
        properties[key] = {
          ...properties[key],
          ...(c.pattern !== undefined ? { pattern: c.pattern } : {}),
          ...(c.notIn ? { [NOT_IN]: c.notIn } : {}),
        };
      }
    }
    const node = {
      ...rest,
      properties,
      required: [...new Set([...(rest.required ?? []), disc, ...over.required])],
    };
    for (const { guard, checks } of over.guarded) {
      for (const key of Object.keys(checks)) stringProp(properties, key, [...path, key]);
      const [head, ...tail] = guard.path;
      const target = properties[head];
      if (
        tail.length > 1 ||
        !isObject(target) ||
        (tail.length === 1 && (target.type !== "object" || target.properties !== undefined))
      ) {
        fail(
          [...path, ...guard.path],
          "a guard reads one property, or one key of a property that is a free object",
        );
      }
      node[GUARDED] = [...(node[GUARDED] ?? []), { guard, checks }];
    }
    return { value, node };
  });
  const fallback = {
    ...rest,
    properties: { ...baseProps, [disc]: { ...baseProps[disc], [NOT_IN]: [...byValue.keys()] } },
  };
  return { rest, plain, disc, branches, fallback };
}

/**
 * Rewrite every conditional `allOf` in a schema tree into plain JSON Schema
 * (an `anyOf` of the branches plus the fallback), for the TypeScript emitter.
 * Returns a new tree.
 */
export function expandConditionals(node, path = []) {
  if (Array.isArray(node)) return node.map((n, i) => expandConditionals(n, [...path, String(i)]));
  if (!isObject(node)) return node;
  if (hasConditional(node)) {
    const { plain, branches, fallback } = splitConditional(node, path);
    // Refinements (pattern, not-in lists, guarded checks) are not types: the
    // arms keep the plain base property.
    const arms = [...branches.map((b) => b.node), fallback].map((arm) => {
      const copy = Object.fromEntries(Object.entries(arm).filter(([k]) => k !== GUARDED));
      copy.properties = Object.fromEntries(
        Object.entries(arm.properties).map(([key, p]) =>
          isObject(p) && NOT_IN in p
            ? [key, Object.fromEntries(Object.entries(p).filter(([k]) => k !== NOT_IN))]
            : [key, p],
        ),
      );
      return expandConditionals(copy, path);
    });
    const union = { anyOf: arms };
    if (plain.length === 0) return union;
    return { allOf: [union, ...plain.map((p) => expandConditionals(p, path))] };
  }
  const out = {};
  for (const [k, v] of Object.entries(node)) out[k] = expandConditionals(v, [...path, k]);
  return out;
}
