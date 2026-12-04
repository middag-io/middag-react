import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { compareContracts } from "../../packages/contracts-codegen/lib/index.mjs";

/**
 * Shared conformance vectors of the producer's wire compat rules (middag-io/ui,
 * tag v2.0.0-rc.7), see fixtures/ui-vectors/SOURCE.md. The client gate must give
 * the producer's verdict on each, except the divergences named below.
 */
const ROOT = join(import.meta.dirname, "fixtures", "ui-vectors");

type Verdict = "break" | "addition" | "none";

/**
 * Vectors where the client gate knowingly differs from the producer (listed in
 * the producer's README, "Known divergences"). The test pins the client verdict,
 * so a change on either side (the client aligned, or the vector changed) fails
 * here and the entry has to be revisited.
 */
const KNOWN_DIVERGENCES: Record<string, { client: Verdict; reason: string }> = {
  "additional-properties-tightened": {
    client: "none",
    reason: "the client does not model additionalProperties (producer is stricter)",
  },
  "property-names-added": {
    client: "none",
    reason: "the client does not model propertyNames (producer is stricter)",
  },
  "type-added": {
    client: "none",
    reason: "the client compares type sets only when both sides have one (producer is stricter)",
  },
  "allof-if-then-new-value": {
    client: "break",
    reason:
      "the client breaks on any new allOf entry; the producer accepts one for a new discriminator value (client is stricter)",
  },
};

const vectors = readdirSync(ROOT)
  .filter((name) => statSync(join(ROOT, name)).isDirectory())
  .sort();

const read = (name: string, file: string) =>
  JSON.parse(readFileSync(join(ROOT, name, `${file}.json`), "utf8")) as Record<string, unknown>;

function clientVerdict(name: string): Verdict {
  const base = read(name, "base");
  const next = read(name, "next");
  const report = compareContracts(
    { version: "1", defs: (base.$defs ?? {}) as Record<string, unknown> },
    { version: "1", defs: (next.$defs ?? {}) as Record<string, unknown> },
  );
  if (report.breaks.length) return "break";
  return report.additions.length ? "addition" : "none";
}

describe("producer conformance vectors (middag-io/ui v2.0.0-rc.7)", () => {
  it("has the vectors", () => {
    expect(vectors.length).toBeGreaterThanOrEqual(26);
  });

  it("names only vectors that exist", () => {
    for (const name of Object.keys(KNOWN_DIVERGENCES)) expect(vectors).toContain(name);
  });

  for (const name of vectors) {
    const expected = (read(name, "expected") as { verdict: Verdict }).verdict;
    const known = KNOWN_DIVERGENCES[name];
    if (known) {
      it(`${name}: known divergence (${known.reason})`, () => {
        const got = clientVerdict(name);
        expect(got).not.toBe(expected);
        expect(got).toBe(known.client);
      });
    } else {
      it(`${name}: ${expected}`, () => {
        expect(clientVerdict(name)).toBe(expected);
      });
    }
  }
});
