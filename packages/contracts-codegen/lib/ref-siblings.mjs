/**
 * ref-siblings.mjs — lift the validation siblings of a `$ref` into an allOf.
 *
 * JSON Schema 2020-12 applies the keywords beside a `$ref` together with the
 * referenced schema: `{ $ref: "#/$defs/Base", properties: { min: ... } }` is
 * Base and the extra properties. Both generators resolve a `$ref` node to the
 * referenced name and drop its siblings, so the node is rewritten as
 * `{ allOf: [{ $ref }, { type: "object", properties, ... }] }` first, the shape
 * the generators already read as an intersection (`Base & { min?: ... }` and
 * `z.intersection(BaseSchema, z.object(...))`).
 *
 * Annotations (description, title, ...) stay on the outer node. A `$ref` with
 * only annotations beside it is left as it is, so its output does not change.
 */

/**
 * Keywords that carry no validation of the instance: annotations, identifiers
 * and embedded definitions (and `format`, an annotation in 2020-12 by
 * default). They stay on the outer node.
 */
const ANNOTATIONS = new Set([
  "$id",
  "$anchor",
  "$dynamicAnchor",
  "$schema",
  "$defs",
  "format",
  "$comment",
  "title",
  "description",
  "default",
  "examples",
  "deprecated",
  "readOnly",
  "writeOnly",
]);

/**
 * Return a copy of `node` in which every `$ref` with validation siblings is an
 * allOf of the `$ref` and those siblings. The input is not modified.
 */
export function liftRefSiblings(node) {
  if (Array.isArray(node)) return node.map(liftRefSiblings);
  if (!node || typeof node !== "object") return node;

  const out = {};
  for (const [key, value] of Object.entries(node)) out[key] = liftRefSiblings(value);
  if (typeof out.$ref !== "string") return out;

  const outer = {};
  const siblings = {};
  for (const [key, value] of Object.entries(out)) {
    if (key === "$ref") continue;
    if (ANNOTATIONS.has(key) || key.startsWith("x-")) outer[key] = value;
    else siblings[key] = value;
  }
  if (Object.keys(siblings).length === 0) return out;
  if ("allOf" in siblings) {
    throw new Error("contracts-codegen: a $ref with an allOf beside it is not supported");
  }

  // Properties beside a $ref describe an object: say so, so both generators read it as one.
  if (siblings.type === undefined && (siblings.properties || siblings.required)) {
    siblings.type = "object";
  }
  return { ...outer, allOf: [{ $ref: out.$ref }, siblings] };
}
