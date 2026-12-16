/**
 * `mirror()` promotes the recorded source when the bytes already match.
 *
 * The client is built against a mirror taken from the producer's pull request
 * head while the producer has not cut the tag yet. Re-mirroring on the tag
 * that then ships those schemas has nothing to copy — the bytes are identical
 * — and used to return early, leaving a pull request named as the source of a
 * published package, in `SOURCE.json` and in the banner of every generated
 * file. The record moves even when the content does not.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mirror, sha256, writeSource } from "../../packages/contracts-codegen/lib/index.mjs";

const RAW = JSON.stringify(
  {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://ui-docs.middag.io/schemas/a.json",
    "x-contract-version": "2",
    $defs: { Page: { type: "object", properties: { title: { type: "string" } } } },
  },
  null,
  2,
);

const PR_REF = "refs/pull/179/head";
const TAG = "v2.0.0-rc.11";
const TAG_SHA = "9eb993cf244e906f75d418bb9ae3abab502bf9b9";

const dirs: string[] = [];

/** A contracts package whose mirror was taken from a pull request head. */
function fixture(dir: string, ref: string) {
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
  mkdirSync(join(dir, "schema"), { recursive: true });
  writeFileSync(join(dir, "schema", "a.json"), RAW);
  writeSource(dir, {
    repository: "middag-io/middag-php-ui",
    ref,
    sha: "e6365127af1412368eee1846ab1a1d38c1c86679",
    path: "schema",
    files: { "a.json": sha256(RAW) },
  });
}

/** The producer serves the same bytes at the tag, and resolves it to a sha. */
function stubProducer() {
  const fetchMock = vi.fn((url: string) =>
    Promise.resolve(
      url.includes("/commits/")
        ? new Response(TAG_SHA)
        : new Response(RAW, { headers: { "Content-Type": "application/json" } }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const source = (dir: string) =>
  JSON.parse(readFileSync(join(dir, "schema", "SOURCE.json"), "utf8"));

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "contracts-mirror-"));
  dirs.push(dir);
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("mirror provenance", () => {
  it("moves the record from a pull request head to the tag that shipped it", async () => {
    fixture(dir, PR_REF);
    stubProducer();

    const result = await mirror(dir, { repository: "middag-io/middag-php-ui", ref: TAG });

    // Nothing was copied: the schemas are byte-identical.
    expect(result.changed).toBe(false);
    expect(result.provenance).toEqual({ from: PR_REF, to: TAG });

    const recorded = source(dir);
    expect(recorded.ref).toBe(TAG);
    expect(recorded.sha).toBe(TAG_SHA);
    expect(recorded.files).toEqual({ "a.json": sha256(RAW) });
    // The schema on disk is untouched.
    expect(readFileSync(join(dir, "schema", "a.json"), "utf8")).toBe(RAW);
  });

  it("says nothing when the record already names the ref asked for", async () => {
    fixture(dir, TAG);
    stubProducer();

    const result = await mirror(dir, { repository: "middag-io/middag-php-ui", ref: TAG });

    expect(result).toEqual({ changed: false });
    // The sha of the fixture is left as it was: nothing was rewritten.
    expect(source(dir).sha).toBe("e6365127af1412368eee1846ab1a1d38c1c86679");
  });
});
