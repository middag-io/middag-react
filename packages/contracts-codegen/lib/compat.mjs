/**
 * Wire compatibility between two versions of a schema set.
 *
 * The producer (PHP) only makes additive changes within one
 * `x-contract-version`. This compares the previous mirror with the new one and
 * reports what breaks a TypeScript consumer:
 *
 * - a $def or a property removed;
 * - a property that became required (an existing optional one, or a new one);
 * - a type narrowed: a type removed from the type set, an enum value removed,
 *   a const changed, a $ref pointing elsewhere, a union branch removed.
 *
 * A removed `if`/`then`/`else`/`not` relaxes a constraint: it is reported as a
 * relaxation, neither a break nor an addition.
 *
 * A producer release that must break the wire on purpose can be listed in the
 * exceptions file (see {@link applyExceptions}): exact tag, exact path and
 * change; a stale entry fails.
 *
 * A new $def, a new optional property or a new enum value is additive, except
 * a new value in an enum that is not annotated `"x-enum-policy": "open"` (a
 * vocabulary the client degrades on an unknown value): an enum without the
 * annotation fails closed and is treated as `"control"`, one the client acts
 * on, so a new value is a break. A policy change from `"open"` to `"control"`
 * tightens the contract and is a break; `"control"` to `"open"` is an addition.
 * Widening is additive too: so is
 * widening a `$ref X` into an `anyOf`/`oneOf` that still has `$ref X` as a
 * branch: every value the old schema accepted is still accepted.
 *
 * A $def whose `description` starts with "Provisional:" in the base mirror is
 * outside the support promise: it is not compared (changing or removing it is
 * never a break) and it is listed in `provisional`. The base decides, so a
 * stable $def that becomes provisional is still compared in that release and
 * only leaves the gate from the next one.
 *
 * The gate only refuses a break once the producer is at `2.0.0-rc.1` or later
 * (the wire freezes at the first release candidate): when the new tag or the
 * base mirror's tag is at or past that floor. Below it, breaks are still
 * reported, but `ok` stays true. A missing or unparseable new tag is enforced,
 * so a caller that does not pass one keeps the strict behaviour. Only the
 * prerelease forms `alpha.N`, `beta.N` and `rc.N` parse; any other prerelease
 * is treated as unparseable.
 */

/** First producer version whose wire breaks are refused. */
export const ENFORCE_FROM = "2.0.0-rc.1";

function parseVersion(tag) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
    String(tag ?? "").trim(),
  );
  if (!match) return null;
  if (match[4] !== undefined && !/^(alpha|beta|rc)\.\d+$/.test(match[4])) return null;
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    pre: match[4] ? match[4].split(".") : [],
  };
}

function comparePre(a, b) {
  if (!a.length || !b.length) return a.length ? -1 : b.length ? 1 : 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const na = /^\d+$/.test(a[i]);
    const nb = /^\d+$/.test(b[i]);
    if (na && nb) {
      if (Number(a[i]) !== Number(b[i])) return Number(a[i]) < Number(b[i]) ? -1 : 1;
    } else if (na !== nb) {
      return na ? -1 : 1;
    } else if (a[i] !== b[i]) {
      return a[i] < b[i] ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Whether a break in the producer release `tag` must fail the gate: true from
 * {@link ENFORCE_FROM} on, and for a missing or unparseable tag.
 */
export function enforcesBreaks(tag) {
  const version = parseVersion(tag);
  if (!version) return true;
  const floor = parseVersion(ENFORCE_FROM);
  for (let i = 0; i < 3; i++) {
    if (version.core[i] !== floor.core[i]) return version.core[i] > floor.core[i];
  }
  return comparePre(version.pre, floor.pre) >= 0;
}

/** Description prefix of a $def the producer keeps outside the support promise. */
export const PROVISIONAL_PREFIX = "Provisional:";

/** Whether a $def is marked provisional by its description. */
export function isProvisional(def) {
  return (
    Boolean(def) &&
    typeof def === "object" &&
    typeof def.description === "string" &&
    def.description.startsWith(PROVISIONAL_PREFIX)
  );
}

/** The values a const/enum pins down, or null when the schema does not pin any. */
function valueSet(node) {
  if (!node || typeof node !== "object") return null;
  if (node.const !== undefined) return [JSON.stringify(node.const)];
  if (Array.isArray(node.enum)) return node.enum.map((v) => JSON.stringify(v));
  return null;
}

/** Whether two schemas provably accept no value in common (false when unsure). */
function provablyDisjoint(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (a.$ref !== undefined || b.$ref !== undefined) return false;
  const ta = typeSet(a);
  const tb = typeSet(b);
  if (ta && tb && ![...ta].some((t) => tb.has(t) || (t === "integer" && tb.has("number")))) {
    return true;
  }
  const va = valueSet(a);
  const vb = valueSet(b);
  if (va && vb && !va.some((v) => vb.includes(v))) return true;
  // A property both alternatives require, with disjoint values or types.
  const requiredByBoth = (a.required ?? []).filter((key) => (b.required ?? []).includes(key));
  return requiredByBoth.some((key) => provablyDisjoint(a.properties?.[key], b.properties?.[key]));
}

const describe = (path) => (path.length ? path.join(".") : "(root)");

function typeSet(node) {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node.type)) return new Set(node.type);
  if (typeof node.type === "string") return new Set([node.type]);
  return null;
}

/** Keywords that never change which values a schema accepts. */
const ANNOTATIONS = new Set(["description", "title", "$comment", "examples", "deprecated"]);

/**
 * `next` is `{anyOf: [..., {$ref: ref}, ...]}` and nothing else that could
 * reject a value (annotations and `x-*` keys aside), so every value the old
 * `$ref` accepted still validates. `oneOf` is not a widening: a new branch that
 * overlaps the old one makes those values fail.
 */
function isPureWidening(ref, next) {
  if (!Array.isArray(next.anyOf)) return false;
  if (
    !next.anyOf.some((branch) => branch && branch.$ref === ref && Object.keys(branch).length === 1)
  )
    return false;
  return Object.keys(next).every(
    (key) => key === "anyOf" || ANNOTATIONS.has(key) || key.startsWith("x-"),
  );
}

function compareNode(base, next, path, breaks, additions, relaxations) {
  if (base === next) return;
  if (base === true || base === undefined) return;
  if (next === true || next === undefined) return;
  if (typeof base !== "object" || typeof next !== "object" || base === null || next === null) {
    if (JSON.stringify(base) !== JSON.stringify(next))
      breaks.push(`${describe(path)}: schema changed`);
    return;
  }

  if (base.$ref !== undefined && next.$ref === undefined && isPureWidening(base.$ref, next)) {
    additions.push(`${describe(path)}: $ref ${base.$ref} widened to anyOf`);
    return;
  }

  if (base.$ref !== undefined || next.$ref !== undefined) {
    if (base.$ref !== next.$ref) {
      breaks.push(`${describe(path)}: $ref ${base.$ref ?? "(none)"} -> ${next.$ref ?? "(none)"}`);
    }
    return;
  }

  if (base.const !== undefined || next.const !== undefined) {
    if (JSON.stringify(base.const) !== JSON.stringify(next.const)) {
      breaks.push(
        `${describe(path)}: const ${JSON.stringify(base.const)} -> ${JSON.stringify(next.const)}`,
      );
    }
  }

  if (Array.isArray(base.enum)) {
    if (!Array.isArray(next.enum)) {
      if (next.const !== undefined) breaks.push(`${describe(path)}: enum narrowed to a const`);
    } else {
      const kept = new Set(next.enum.map((e) => JSON.stringify(e)));
      for (const value of base.enum) {
        if (!kept.has(JSON.stringify(value))) {
          breaks.push(`${describe(path)}: enum value ${JSON.stringify(value)} removed`);
        }
      }
      // `x-enum-policy` tells how a consumer treats a value it does not know:
      // "open" degrades it, so a new value is additive; "control" drives
      // behaviour, so a client built before the value cannot handle it and
      // adding one breaks. A missing annotation fails closed as "control".
      const policyOf = (node) => (node["x-enum-policy"] === "open" ? "open" : "control");
      const basePolicy = policyOf(base);
      const nextPolicy = policyOf(next);
      const policy = next["x-enum-policy"] === undefined ? basePolicy : nextPolicy;
      const old = new Set(base.enum.map((e) => JSON.stringify(e)));
      for (const value of next.enum) {
        if (!old.has(JSON.stringify(value))) {
          const line = `${describe(path)}: enum value ${JSON.stringify(value)} added`;
          if (policy === "control") breaks.push(line);
          else additions.push(line);
        }
      }
      if (base["x-enum-policy"] === "open" && next["x-enum-policy"] !== "open") {
        breaks.push(`${describe(path)}: enum policy open -> control`);
      } else if (base["x-enum-policy"] !== "open" && next["x-enum-policy"] === "open") {
        additions.push(`${describe(path)}: enum policy control -> open`);
      }
    }
  }

  const baseTypes = typeSet(base);
  const nextTypes = typeSet(next);
  if (baseTypes && nextTypes) {
    for (const t of baseTypes) {
      // integer narrows number; number widening integer is fine.
      if (!nextTypes.has(t) && !(t === "integer" && nextTypes.has("number"))) {
        breaks.push(`${describe(path)}: type "${t}" removed`);
      }
    }
    // A type added to the set widens what the producer may emit: a reader
    // built on the base type never handles it (the same reason a new value in
    // a control enum is a break). `integer` to `number` stays accepted. Only a
    // pure widening is reported here: a type swap already breaks on the type it
    // removed, and reporting the new one too would double-count the same change.
    if ([...baseTypes].every((t) => nextTypes.has(t))) {
      for (const t of nextTypes) {
        if (!baseTypes.has(t)) breaks.push(`${describe(path)}: type "${t}" added`);
      }
    }
  }

  // Conditional keywords can narrow what a property accepts (a typed payload
  // bound to a discriminator), so any new or changed one is reported.
  // The break text is exactly `<path>: <change>`; the exceptions file matches
  // on it, so keep it free of free-form detail.
  if (Array.isArray(next.allOf) && !Array.isArray(base.allOf)) {
    breaks.push(`${describe(path)}: allOf added`);
  }
  for (const key of ["if", "then", "else", "not"]) {
    if (JSON.stringify(base[key]) === JSON.stringify(next[key])) continue;
    if (next[key] === undefined) {
      // Dropping a constraint widens what is accepted: never a break, and not
      // an addition either.
      relaxations.push(`${describe(path)}: ${key} removed`);
    } else {
      breaks.push(`${describe(path)}: ${key} ${base[key] === undefined ? "added" : "changed"}`);
    }
  }

  for (const key of ["oneOf", "anyOf", "allOf"]) {
    const a = base[key];
    const b = next[key];
    if (!Array.isArray(a)) continue;
    if (!Array.isArray(b)) {
      breaks.push(`${describe(path)}: ${key} removed`);
      continue;
    }
    if (key !== "allOf" && b.length < a.length) {
      breaks.push(`${describe(path)}: ${key} lost ${a.length - b.length} branch(es)`);
    }
    if (key === "allOf" && b.length > a.length) {
      breaks.push(`${describe(path)}: allOf gained ${b.length - a.length} member(s)`);
    }
    // A new alternative widens what the producer may emit, so a reader built
    // on the base misses it. A `oneOf` one that is provably disjoint from every
    // other alternative is only additive; one that may overlap makes values
    // match two alternatives, which `oneOf` rejects.
    if (key === "anyOf" && b.length > a.length) {
      breaks.push(`${describe(path)}: anyOf gained ${b.length - a.length} alternative(s)`);
    }
    if (key === "oneOf" && b.length > a.length) {
      for (let i = a.length; i < b.length; i++) {
        const disjoint = b.every((other, j) => j === i || provablyDisjoint(b[i], other));
        if (disjoint) additions.push(`${describe(path)}: oneOf[${i}] alternative added`);
        else breaks.push(`${describe(path)}: oneOf[${i}] alternative may overlap`);
      }
    }
    const shared = Math.min(a.length, b.length);
    for (let i = 0; i < shared; i++)
      compareNode(a[i], b[i], [...path, `${key}[${i}]`], breaks, additions, relaxations);
  }

  const baseProps = base.properties ?? {};
  const nextProps = next.properties ?? {};
  const baseRequired = new Set(base.required ?? []);
  const nextRequired = new Set(next.required ?? []);
  for (const key of Object.keys(baseProps)) {
    if (!(key in nextProps)) {
      breaks.push(`${describe([...path, key])}: property removed`);
      continue;
    }
    compareNode(baseProps[key], nextProps[key], [...path, key], breaks, additions, relaxations);
  }
  for (const key of Object.keys(nextProps)) {
    if (!(key in baseProps)) {
      if (nextRequired.has(key)) breaks.push(`${describe([...path, key])}: new required property`);
      else additions.push(`${describe([...path, key])}: optional property added`);
    }
  }
  for (const key of nextRequired) {
    if (key in baseProps && !baseRequired.has(key)) {
      breaks.push(`${describe([...path, key])}: became required`);
    }
  }

  if (base.items !== undefined && next.items !== undefined) {
    compareNode(base.items, next.items, [...path, "[]"], breaks, additions, relaxations);
  }
  if (
    base.additionalProperties &&
    typeof base.additionalProperties === "object" &&
    next.additionalProperties &&
    typeof next.additionalProperties === "object"
  ) {
    compareNode(
      base.additionalProperties,
      next.additionalProperties,
      [...path, "{}"],
      breaks,
      additions,
      relaxations,
    );
  }
}

/**
 * Match the breaks against the accepted exceptions of the exact producer tag.
 * An exception is `{ path, change }` and matches the break `<path>: <change>`
 * exactly. Entries of other tags are ignored. An entry for this tag that
 * matches nothing is `unused` (stale), unless the base mirror already comes
 * from this same tag (the exception was consumed when that mirror landed).
 * @returns {{ accepted: string[], unused: string[] }}
 */
function applyExceptions(breaks, base, options) {
  const tag = options.producerTag;
  const entries = (options.exceptions ?? []).filter(
    (e) => tag !== undefined && e.producerTag === tag,
  );
  const accepted = [];
  const unused = [];
  const listed = new Set();
  for (const entry of entries) {
    for (const item of entry.accept ?? []) listed.add(`${item.path}: ${item.change}`);
  }
  for (const line of breaks) if (listed.has(line)) accepted.push(line);
  if (options.baseTag !== tag) {
    for (const entry of entries) {
      for (const item of entry.accept ?? []) {
        const key = `${item.path}: ${item.change}`;
        if (!breaks.includes(key)) unused.push(`${tag} ${key}`);
      }
    }
  }
  return { accepted, unused };
}

/**
 * @param {{ version: string, defs: Record<string, unknown>, schemas?: Record<string, unknown> }} base
 * @param {{ version: string, defs: Record<string, unknown>, schemas?: Record<string, unknown> }} next
 *   `schemas` maps each schema file of a mirror to its JSON; when both sides
 *   carry it, a file of `base` missing from `next` is a break
 *   (`<file>: schema removed`), or provisional when the base file is.
 * @param {{ producerTag?: string, baseTag?: string, exceptions?: {producerTag: string, accept: {path: string, change: string}[]}[] }} [options]
 *   release tag of the producer that made `next`, and the tag the base mirror
 *   came from; a break is refused when either is at or past
 *   {@link ENFORCE_FROM}, or when `producerTag` is missing or unparseable.
 *   `exceptions` are the entries of the compat exceptions file.
 * @returns {{ level: "none" | "patch" | "additive" | "breaking", versionBumped: boolean, enforced: boolean, ok: boolean, breaks: string[], additions: string[], relaxations: string[], provisional: string[], accepted: string[], unused: string[] }}
 */
export function compareContracts(base, next, options = {}) {
  const breaks = [];
  const additions = [];
  const relaxations = [];
  const provisional = [];
  for (const name of Object.keys(base.defs)) {
    if (isProvisional(base.defs[name])) {
      provisional.push(name);
      continue;
    }
    if (!(name in next.defs)) {
      breaks.push(`${name}: $def removed`);
      continue;
    }
    compareNode(base.defs[name], next.defs[name], [name], breaks, additions, relaxations);
  }
  for (const name of Object.keys(next.defs)) {
    if (!(name in base.defs)) additions.push(`${name}: $def added`);
  }
  if (base.schemas && next.schemas) {
    for (const [file, schema] of Object.entries(base.schemas)) {
      if (file in next.schemas) continue;
      if (isProvisional(schema)) provisional.push(file);
      else breaks.push(`${file}: schema removed`);
    }
  }

  const versionBumped = Number(next.version) > Number(base.version);
  const changed = JSON.stringify(base.defs) !== JSON.stringify(next.defs);
  const level = breaks.length
    ? "breaking"
    : additions.length
      ? "additive"
      : changed
        ? "patch"
        : "none";
  const { accepted, unused } = applyExceptions(breaks, base, options);
  const enforced =
    enforcesBreaks(options.producerTag) ||
    (options.baseTag !== undefined && enforcesBreaks(options.baseTag));
  return {
    level,
    versionBumped,
    enforced,
    ok:
      unused.length === 0 &&
      (breaks.length === 0 ||
        versionBumped ||
        !enforced ||
        (accepted.length > 0 && accepted.length === breaks.length)),
    breaks,
    additions,
    relaxations,
    provisional,
    accepted,
    unused,
  };
}
