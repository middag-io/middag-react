import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import {
  compareContracts,
  compat,
  enforcesBreaks,
  isProvisional,
} from "../../packages/contracts-codegen/lib/index.mjs";

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
});
const contract = (defs: Record<string, unknown>, version = "1") => ({ version, defs });

describe("compareContracts", () => {
  const base = contract({
    Page: obj(
      {
        title: { type: "string" },
        kind: { enum: ["a", "b"], "x-enum-policy": "open" },
        size: { type: "integer" },
      },
      ["title"],
    ),
    Old: { type: "string" },
  });

  it("reports identical contracts as none", () => {
    expect(compareContracts(base, base)).toMatchObject({ level: "none", ok: true, breaks: [] });
  });

  it("treats a description-only change as a patch", () => {
    const next = structuredClone(base);
    (next.defs.Old as Record<string, unknown>).description = "now documented";
    expect(compareContracts(base, next).level).toBe("patch");
  });

  it("treats new defs, optional fields and enum values as additive", () => {
    const next = contract({
      Page: obj(
        {
          title: { type: "string" },
          kind: { enum: ["a", "b", "c"], "x-enum-policy": "open" },
          size: { type: "integer" },
          note: { type: "string" },
        },
        ["title"],
      ),
      Old: { type: "string" },
      New: { type: "boolean" },
    });
    const report = compareContracts(base, next);
    expect(report).toMatchObject({ level: "additive", ok: true, breaks: [] });
    expect(report.additions).toEqual(
      expect.arrayContaining([
        'Page.kind: enum value "c" added',
        "Page.note: optional property added",
        "New: $def added",
      ]),
    );
  });

  describe("x-enum-policy", () => {
    const withPolicy = (values: string[], policy?: string) =>
      contract({
        Page: obj({
          kind: { enum: values, ...(policy ? { "x-enum-policy": policy } : {}) },
        }),
      });

    it("reports a new value of a control enum as a break", () => {
      const report = compareContracts(
        withPolicy(["a", "b"], "control"),
        withPolicy(["a", "b", "c"], "control"),
        { producerTag: "v2.0.0-rc.7" },
      );
      expect(report.level).toBe("breaking");
      expect(report.breaks).toEqual(['Page.kind: enum value "c" added']);
      expect(report.additions).toEqual([]);
      expect(report.ok).toBe(false);
    });

    it("reads the policy from the base side when the new side drops it", () => {
      const report = compareContracts(withPolicy(["a"], "control"), withPolicy(["a", "b"]));
      expect(report.breaks).toEqual(['Page.kind: enum value "b" added']);
    });

    it("keeps a new value of an open enum additive", () => {
      const report = compareContracts(
        withPolicy(["a", "b"], "open"),
        withPolicy(["a", "b", "c"], "open"),
      );
      expect(report).toMatchObject({ level: "additive", ok: true, breaks: [] });
      expect(report.additions).toEqual(['Page.kind: enum value "c" added']);
    });

    it("treats an enum without the annotation as control: a new value breaks", () => {
      const report = compareContracts(withPolicy(["a", "b"]), withPolicy(["a", "b", "c"]), {
        producerTag: "v2.0.0-rc.7",
      });
      expect(report.level).toBe("breaking");
      expect(report.breaks).toEqual(['Page.kind: enum value "c" added']);
      expect(report.additions).toEqual([]);
      expect(report.ok).toBe(false);
    });

    it("reports a policy change from open to control as a break", () => {
      const report = compareContracts(withPolicy(["a"], "open"), withPolicy(["a"], "control"));
      expect(report.level).toBe("breaking");
      expect(report.breaks).toEqual(["Page.kind: enum policy open -> control"]);
    });

    it("reports a policy change from control to open as an addition", () => {
      const report = compareContracts(withPolicy(["a"], "control"), withPolicy(["a"], "open"));
      expect(report).toMatchObject({ level: "additive", breaks: [] });
      expect(report.additions).toEqual(["Page.kind: enum policy control -> open"]);
    });

    it("does not break when the annotation is only added", () => {
      const report = compareContracts(withPolicy(["a"]), withPolicy(["a"], "control"));
      expect(report.level).not.toBe("breaking");
    });

    it("still reports a removed value of a control enum as removed", () => {
      const report = compareContracts(
        withPolicy(["a", "b"], "control"),
        withPolicy(["a"], "control"),
      );
      expect(report.breaks).toEqual(['Page.kind: enum value "b" removed']);
    });
  });

  it("flags removals, new required fields and narrowed types", () => {
    const next = contract({
      Page: obj(
        {
          title: { type: "boolean" },
          kind: { enum: ["a"] },
          size: { type: "integer" },
          owner: { type: "string" },
        },
        ["title", "size", "owner"],
      ),
    });
    const report = compareContracts(base, next);
    expect(report.level).toBe("breaking");
    expect(report.ok).toBe(false);
    expect(report.breaks).toEqual(
      expect.arrayContaining([
        "Old: $def removed",
        'Page.title: type "string" removed',
        'Page.kind: enum value "b" removed',
        "Page.size: became required",
        "Page.owner: new required property",
      ]),
    );
  });

  it("accepts a breaking change that bumps x-contract-version", () => {
    const next = contract({ Page: obj({}) }, "2");
    expect(compareContracts(base, next)).toMatchObject({
      level: "breaking",
      versionBumped: true,
      ok: true,
    });
  });

  it("flags a $ref that points elsewhere and a lost union branch", () => {
    const a = contract({ X: { oneOf: [{ $ref: "#/$defs/A" }, { $ref: "#/$defs/B" }] } });
    const b = contract({ X: { oneOf: [{ $ref: "#/$defs/C" }] } });
    expect(compareContracts(a, b).breaks).toEqual([
      "X: oneOf lost 1 branch(es)",
      "X.oneOf[0]: $ref #/$defs/A -> #/$defs/C",
    ]);
  });

  it("treats widening a $ref into an anyOf that keeps it as additive", () => {
    const a = contract({ S: obj({ errors: { $ref: "#/$defs/FormErrors" } }) });
    const b = contract({
      S: obj({
        errors: {
          description: "errors",
          anyOf: [{ $ref: "#/$defs/FormErrors" }, { $ref: "#/$defs/Bags" }],
        },
      }),
    });
    const report = compareContracts(a, b);
    expect(report).toMatchObject({ level: "additive", ok: true, breaks: [] });
    expect(report.additions).toContain("S.errors: $ref #/$defs/FormErrors widened to anyOf");
  });

  it("does not treat a $ref turned into a narrowing union as a widening", () => {
    const X = { $ref: "#/$defs/X" };
    const a = contract({ S: obj({ v: X }) });
    const shapes = [
      { oneOf: [X, { type: "object" }] },
      { oneOf: [X, X] },
      { anyOf: [X], type: "null" },
      { anyOf: [X], enum: [1] },
      { anyOf: [X, { type: "null" }], not: {} },
      { anyOf: [X, { type: "null" }], allOf: [{ type: "null" }] },
      { anyOf: [{ ...X, type: "null" }] },
    ];
    for (const shape of shapes) {
      const report = compareContracts(a, contract({ S: obj({ v: shape }) }), {
        producerTag: "v2.0.0",
      });
      expect(report.ok, JSON.stringify(shape)).toBe(false);
    }
  });

  it("still flags a $ref replaced by a union that drops it", () => {
    const a = contract({ S: obj({ errors: { $ref: "#/$defs/FormErrors" } }) });
    const b = contract({ S: obj({ errors: { anyOf: [{ $ref: "#/$defs/Bags" }] } }) });
    expect(compareContracts(a, b).ok).toBe(false);
  });

  describe("release-candidate gate", () => {
    const broken = contract({ Page: obj({}) });

    it("reports but does not refuse a break from a producer below 2.0.0-rc.1", () => {
      for (const tag of ["v1.14.0", "1.99.9", "v2.0.0-alpha.3", "v2.0.0-beta.1", "v2.0.0-rc.0"]) {
        const report = compareContracts(base, broken, { producerTag: tag });
        expect(report).toMatchObject({ level: "breaking", enforced: false, ok: true });
        expect(report.breaks).toContain("Old: $def removed");
      }
    });

    it("refuses a break from 2.0.0-rc.1 on", () => {
      for (const tag of [
        "v2.0.0-rc.1",
        "2.0.0-rc.2",
        "v2.0.0-rc.10",
        "v2.0.0",
        "v2.1.0",
        "v3.0.0-rc.1",
      ]) {
        expect(compareContracts(base, broken, { producerTag: tag })).toMatchObject({
          enforced: true,
          ok: false,
        });
      }
    });

    it("enforces when the producer tag is missing or unparseable", () => {
      expect(compareContracts(base, broken)).toMatchObject({ enforced: true, ok: false });
      for (const tag of ["", "main", "v1.14", "latest", "v2.0.0-RC.1", "v2.0.0-rc", "v2.0.0-0"]) {
        expect(enforcesBreaks(tag)).toBe(true);
      }
      for (const tag of ["v1.15.0-final", "v1.15.0-preview.1"]) {
        expect(enforcesBreaks(tag)).toBe(true);
      }
    });

    it("enforces when the base mirror already came from 2.0.0-rc.1 or later", () => {
      expect(
        compareContracts(base, broken, { producerTag: "v1.15.0", baseTag: "v2.0.0-rc.2" }),
      ).toMatchObject({ enforced: true, ok: false });
      expect(
        compareContracts(base, broken, { producerTag: "v1.15.0", baseTag: "v1.14.0" }),
      ).toMatchObject({ enforced: false, ok: true });
    });

    it("lets a version bump pass even when enforced", () => {
      expect(
        compareContracts(base, contract({ Page: obj({}) }, "2"), { producerTag: "v2.0.0" }).ok,
      ).toBe(true);
    });
  });

  describe("compat() reads the producer tags from SOURCE.json", () => {
    const dirs: string[] = [];
    afterEach(() => {
      for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
    });
    const schema = (defs: Record<string, unknown>) =>
      JSON.stringify({ "x-contract-version": "2", $defs: defs });
    const mirrorDir = (defs: Record<string, unknown>, ref?: string) => {
      const dir = mkdtempSync(join(tmpdir(), "compat-"));
      dirs.push(dir);
      writeFileSync(join(dir, "a.json"), schema(defs));
      if (ref) writeFileSync(join(dir, "SOURCE.json"), JSON.stringify({ ref }));
      return dir;
    };
    const pkg = (defs: Record<string, unknown>, ref?: string) => {
      const dir = mkdtempSync(join(tmpdir(), "compat-pkg-"));
      dirs.push(dir);
      writeFileSync(
        join(dir, "contracts.config.json"),
        JSON.stringify({
          packageName: "@test/contracts",
          schemas: ["a.json"],
          idPrefix: "https://ui-docs.middag.io/",
          out: "src/generated",
          producer: "middag-io/ui",
        }),
      );
      mkdirSync(join(dir, "schema"));
      writeFileSync(join(dir, "schema", "a.json"), schema(defs));
      if (ref) writeFileSync(join(dir, "schema", "SOURCE.json"), JSON.stringify({ ref }));
      return dir;
    };
    const before = { Page: obj({ a: { type: "string" } }), Gone: { type: "string" } };
    const after = { Page: obj({ a: { type: "string" } }) };

    it("reports a pre-rc break without failing", () => {
      const report = compat(pkg(after, "v1.14.0"), mirrorDir(before, "v1.13.1"));
      expect(report).toMatchObject({ level: "breaking", enforced: false, ok: true });
    });

    it("refuses a break from an rc producer", () => {
      const report = compat(pkg(after, "v2.0.0-rc.1"), mirrorDir(before, "v1.14.0"));
      expect(report).toMatchObject({ enforced: true, ok: false });
    });

    it("refuses a break against an rc base even from an older-line tag", () => {
      const report = compat(pkg(after, "v1.15.0"), mirrorDir(before, "v2.0.0-rc.1"));
      expect(report).toMatchObject({ enforced: true, ok: false });
    });

    it("stays strict without a SOURCE.json", () => {
      expect(compat(pkg(after), mirrorDir(before))).toMatchObject({ enforced: true, ok: false });
    });

    it("compares a schema the base mirror does not have yet as additions only", () => {
      const dir = pkg(before, "v2.0.0-rc.3");
      const config = join(dir, "contracts.config.json");
      writeFileSync(
        config,
        JSON.stringify({
          packageName: "@test/contracts",
          schemas: ["a.json", "b.json"],
          idPrefix: "https://ui-docs.middag.io/",
          out: "src/generated",
          producer: "middag-io/ui",
        }),
      );
      writeFileSync(join(dir, "schema", "b.json"), schema({ Extra: { type: "string" } }));
      const report = compat(dir, mirrorDir(before, "v2.0.0-rc.2"));
      expect(report).toMatchObject({ level: "additive", ok: true });
    });

    it("still catches a break in the schemas the base mirror has", () => {
      const dir = pkg(after, "v2.0.0-rc.3");
      writeFileSync(
        join(dir, "contracts.config.json"),
        JSON.stringify({
          packageName: "@test/contracts",
          schemas: ["a.json", "b.json"],
          idPrefix: "https://ui-docs.middag.io/",
          out: "src/generated",
          producer: "middag-io/ui",
        }),
      );
      writeFileSync(join(dir, "schema", "b.json"), schema({ Extra: { type: "string" } }));
      const report = compat(dir, mirrorDir(before, "v2.0.0-rc.2"));
      expect(report).toMatchObject({ enforced: true, ok: false });
    });

    const baseConfig = (dir: string, schemas: string[]) =>
      writeFileSync(
        join(dir, "contracts.config.json"),
        JSON.stringify({
          packageName: "@test/contracts",
          schemas,
          idPrefix: "https://ui-docs.middag.io/",
          out: "src/generated",
          producer: "middag-io/ui",
        }),
      );

    it("reads the base schema list from the base config and refuses a removed schema", () => {
      const base = mirrorDir(after, "v2.0.0-rc.2");
      baseConfig(base, ["a.json", "b.json"]);
      writeFileSync(join(base, "b.json"), schema({ Page: obj({ a: { type: "string" } }) }));
      const report = compat(pkg(after, "v2.0.0-rc.3"), base);
      expect(report.breaks).toEqual(["b.json: schema removed"]);
      expect(report).toMatchObject({ level: "breaking", enforced: true, ok: false });
    });

    it("reports a removed schema without failing from a pre-rc producer", () => {
      const base = mirrorDir(after, "v1.13.1");
      baseConfig(base, ["a.json", "b.json"]);
      writeFileSync(join(base, "b.json"), schema({ Page: obj({ a: { type: "string" } }) }));
      const report = compat(pkg(after, "v1.14.0"), base);
      expect(report).toMatchObject({
        breaks: ["b.json: schema removed"],
        enforced: false,
        ok: true,
      });
    });

    it("accepts a removed schema listed in compat-exceptions.json for the exact tag", () => {
      const base = mirrorDir(after, "v2.0.0-rc.2");
      baseConfig(base, ["a.json", "b.json"]);
      writeFileSync(join(base, "b.json"), schema({ Page: obj({ a: { type: "string" } }) }));
      const dir = pkg(after, "v2.0.0-rc.3");
      writeFileSync(
        join(dir, "compat-exceptions.json"),
        JSON.stringify([
          {
            producerTag: "v2.0.0-rc.3",
            accept: [{ path: "b.json", change: "schema removed" }],
            reason: "b.json folded into a.json",
          },
        ]),
      );
      expect(compat(dir, base)).toMatchObject({ accepted: ["b.json: schema removed"], ok: true });
    });

    it("does not refuse the removal of a schema the base marks provisional", () => {
      const base = mirrorDir(after, "v2.0.0-rc.2");
      baseConfig(base, ["a.json", "b.json"]);
      writeFileSync(
        join(base, "b.json"),
        JSON.stringify({
          "x-contract-version": "2",
          description: "Provisional: not yet read by a first-party client.",
          $defs: { Page: obj({ a: { type: "string" } }) },
        }),
      );
      const report = compat(pkg(after, "v2.0.0-rc.3"), base);
      expect(report).toMatchObject({ breaks: [], provisional: ["b.json"], ok: true });
    });

    it("still treats a schema new in HEAD as additive when the base has a config", () => {
      const dir = pkg(before, "v2.0.0-rc.3");
      baseConfig(dir, ["a.json", "b.json"]);
      writeFileSync(join(dir, "schema", "b.json"), schema({ Extra: { type: "string" } }));
      const base = mirrorDir(before, "v2.0.0-rc.2");
      baseConfig(base, ["a.json"]);
      expect(compat(dir, base)).toMatchObject({ level: "additive", ok: true });
    });
  });

  describe("provisional definitions", () => {
    const provisional = (def: Record<string, unknown>) => ({
      ...def,
      description: "Provisional: outside the support promise.",
    });
    const stable = contract(
      {
        Page: obj({ title: { type: "string" }, update: { $ref: "#/$defs/Update" } }),
        Update: obj({ mode: { enum: ["replace", "append"] } }, ["mode"]),
      },
      "2",
    );
    const marked = contract(
      {
        Page: stable.defs.Page,
        Update: provisional(stable.defs.Update as Record<string, unknown>),
      },
      "2",
    );
    const opts = { producerTag: "v2.0.0-rc.4", baseTag: "v2.0.0-rc.3" };

    it("recognises the description prefix only at the start", () => {
      expect(isProvisional({ description: "Provisional: later" })).toBe(true);
      expect(isProvisional({ description: "Not Provisional: x" })).toBe(false);
      expect(isProvisional({ type: "string" })).toBe(false);
      expect(isProvisional(undefined)).toBe(false);
    });

    it("does not compare a $def the base marks provisional", () => {
      const changed = contract(
        {
          Page: stable.defs.Page,
          Update: provisional(
            obj({ mode: { enum: ["replace"] }, region: { type: "string" } }, ["mode", "region"]),
          ),
        },
        "2",
      );
      const report = compareContracts(marked, changed, opts);
      expect(report).toMatchObject({ ok: true, breaks: [], provisional: ["Update"] });
    });

    it("does not report the removal of a provisional $def as a break", () => {
      const removed = contract({ Page: obj({ title: { type: "string" } }) }, "2");
      const report = compareContracts(marked, removed, opts);
      // The reference to it from a stable $def is still compared.
      expect(report.breaks).toEqual(["Page.update: property removed"]);
      expect(report.provisional).toEqual(["Update"]);
    });

    it("still compares a stable $def in the release that marks it provisional", () => {
      const demotedAndNarrowed = contract(
        {
          Page: stable.defs.Page,
          Update: provisional(obj({ mode: { enum: ["replace"] } }, ["mode"])),
        },
        "2",
      );
      expect(compareContracts(stable, marked, opts)).toMatchObject({
        ok: true,
        level: "patch",
        provisional: [],
      });
      const report = compareContracts(stable, demotedAndNarrowed, opts);
      expect(report.ok).toBe(false);
      expect(report.breaks).toEqual(['Update.mode: enum value "append" removed']);
    });
  });

  describe("conditional keywords", () => {
    const plain = contract({ Box: obj({ type: { type: "string" } }) }, "2");
    const withAllOf = contract(
      {
        Box: {
          ...obj({ type: { type: "string" } }),
          allOf: [{ if: { properties: { type: { const: "a" } } }, then: {} }],
        },
      },
      "2",
    );

    it("reports a removed if/then/else/not as a relaxation, not an addition", () => {
      const strict = contract({ Box: { ...obj({}), not: { type: "null" } } }, "2");
      const loose = contract({ Box: obj({}) }, "2");
      const report = compareContracts(strict, loose, { producerTag: "v2.0.0" });
      expect(report.relaxations).toEqual(["Box: not removed"]);
      expect(report.additions).toEqual([]);
      expect(report.breaks).toEqual([]);
      expect(report.ok).toBe(true);
    });

    describe("exceptions", () => {
      const rc3 = {
        producerTag: "v2.0.0-rc.3",
        accept: [{ path: "Box", change: "allOf added" }],
        reason: "test",
      };
      const run = (tag: string, exceptions: unknown[], next = withAllOf, baseTag = "v2.0.0-rc.2") =>
        compareContracts(plain, next, { producerTag: tag, baseTag, exceptions } as never);

      it("accepts a break that matches an entry for the exact tag", () => {
        const report = run("v2.0.0-rc.3", [rc3]);
        expect(report).toMatchObject({ level: "breaking", ok: true, unused: [] });
        expect(report.accepted).toEqual(["Box: allOf added"]);
      });

      it("still fails when a second, unlisted break comes with it", () => {
        const box = withAllOf.defs.Box as Record<string, unknown>;
        const next = contract({ Box: { ...box, properties: {} } }, "2");
        const report = run("v2.0.0-rc.3", [rc3], next as never);
        expect(report.ok).toBe(false);
      });

      it("fails for the same change under another tag", () => {
        expect(run("v2.0.0-rc.4", [rc3]).ok).toBe(false);
      });

      it("fails for an entry that matches nothing", () => {
        const report = run("v2.0.0-rc.3", [rc3], plain as never);
        expect(report.ok).toBe(false);
        expect(report.unused).toEqual(["v2.0.0-rc.3 Box: allOf added"]);
      });

      it("does not call an entry stale once the base mirror is that tag", () => {
        expect(run("v2.0.0-rc.3", [rc3], plain as never, "v2.0.0-rc.3").ok).toBe(true);
      });
    });
  });

  describe("widened types and new oneOf/anyOf alternatives", () => {
    const only = (def: unknown) => contract({ Thing: def });
    const verdict = (base: unknown, next: unknown) => {
      const report = compareContracts(only(base), only(next));
      return { breaks: report.breaks, additions: report.additions };
    };
    const kind = (value: string) => ({
      type: "object",
      properties: { kind: { const: value } },
      required: ["kind"],
    });

    it("breaks on a type added to an existing type set", () => {
      expect(verdict({ type: "string" }, { type: ["string", "null"] }).breaks).toEqual([
        'Thing: type "null" added',
      ]);
    });

    it("keeps integer to number accepted and reports a swap once", () => {
      expect(verdict({ type: "integer" }, { type: "number" }).breaks).toEqual([]);
      expect(verdict({ type: "string" }, { type: "array" }).breaks).toEqual([
        'Thing: type "string" removed',
      ]);
    });

    it("breaks on a new anyOf alternative", () => {
      expect(
        verdict({ anyOf: [{ type: "string" }] }, { anyOf: [{ type: "string" }, { type: "null" }] })
          .breaks,
      ).toEqual(["Thing: anyOf gained 1 alternative(s)"]);
    });

    it("breaks on a new oneOf alternative that may overlap", () => {
      expect(
        verdict({ oneOf: [{ type: "object" }] }, { oneOf: [{ type: "object" }, kind("b")] }).breaks,
      ).toEqual(["Thing: oneOf[1] alternative may overlap"]);
    });

    it("breaks on a oneOf alternative behind a $ref, which cannot be proven disjoint", () => {
      expect(
        verdict({ oneOf: [kind("a")] }, { oneOf: [kind("a"), { $ref: "#/$defs/Other" }] }).breaks,
      ).toEqual(["Thing: oneOf[1] alternative may overlap"]);
    });

    it("accepts a oneOf alternative disjoint by type or by a required const", () => {
      expect(
        verdict(
          { oneOf: [{ type: "string" }] },
          { oneOf: [{ type: "string" }, { type: "number" }] },
        ),
      ).toEqual({ breaks: [], additions: ["Thing: oneOf[1] alternative added"] });
      expect(verdict({ oneOf: [kind("a")] }, { oneOf: [kind("a"), kind("b")] })).toEqual({
        breaks: [],
        additions: ["Thing: oneOf[1] alternative added"],
      });
    });
  });
});
