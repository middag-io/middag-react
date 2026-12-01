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
 * shape is noticed instead of silently losing validation.
 *
 * Plain `allOf` items (no `if`) are returned apart so the caller can intersect.
 */

/** Marker on a discriminator node: a string that is none of the listed values. */
export const NOT_IN = "x-codegen-not-in";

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
    (k) => !["properties", "required", "description", "title", "$comment"].includes(k),
  );
  if (condExtra.length) fail(path, `if has unsupported keyword(s) ${condExtra.join(", ")}`);
  const discs = Object.keys(cond.properties ?? {});
  if (discs.length !== 1) fail(path, "if must constrain exactly one property");
  const disc = discs[0];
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
  if (then.properties !== undefined && !isObject(then.properties)) {
    fail(path, "then.properties must be an object");
  }
  return {
    disc,
    value: sub.const,
    properties: then.properties ?? {},
    required: then.required ?? [],
  };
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
  if (notFree.length || (d.type !== undefined && d.type !== "string")) {
    fail(
      [...path, disc],
      `the base discriminator must be a free string (type "string" with no enum, const, $ref or union), got ${
        notFree.length ? notFree.join("/") : `type ${JSON.stringify(d.type)}`
      }`,
    );
  }

  const byValue = new Map();
  for (const it of items) {
    const cur = byValue.get(it.value) ?? { properties: {}, required: [] };
    Object.assign(cur.properties, it.properties);
    cur.required.push(...it.required);
    byValue.set(it.value, cur);
  }
  const branches = [...byValue].map(([value, over]) => ({
    value,
    node: {
      ...rest,
      properties: { ...baseProps, ...over.properties, [disc]: { const: value } },
      required: [...new Set([...(rest.required ?? []), disc, ...over.required])],
    },
  }));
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
    const { plain, branches, fallback, disc } = splitConditional(node, path);
    const arms = [...branches.map((b) => b.node), fallback].map((arm) => {
      const copy = { ...arm, properties: { ...arm.properties } };
      const d = copy.properties[disc];
      if (d && NOT_IN in d) {
        copy.properties[disc] = Object.fromEntries(Object.entries(d).filter(([k]) => k !== NOT_IN));
      }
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
