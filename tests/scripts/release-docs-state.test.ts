/**
 * A release started by hand must end green when there is nothing new to
 * publish, and red on a real error.
 *
 * The component that publishes the docs refuses a version that is already in
 * the bucket, so the workflow asks the bucket first. This suite runs the
 * "Compare the version with the bucket" step of publish.yml with a stubbed
 * `aws`, over a payload on disk.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const WORKFLOW = path.resolve(__dirname, "../../.github/workflows/publish.yml");
const STEP_NAME = "- name: Compare the version with the bucket";
const VERSION = "9.9.9-rc.1";

const KEYS = [
  `middag-react/docs/${VERSION}/index.md`,
  `middag-react/docs/${VERSION}/guides/theme.md`,
  `middag-react/xref/${VERSION}/index.html`,
  `middag-react/schemas/${VERSION}/theme.json`,
];

const tmpDirs: string[] = [];

afterEach(() => {
  while (tmpDirs.length) rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

/** Extracts the `run: |` block of the named step, dedented. */
function extractStepScript(workflow: string, stepName: string): string {
  const lines = workflow.split("\n");
  const stepIndex = lines.findIndex((line) => line.trim() === stepName);
  if (stepIndex < 0) throw new Error(`step not found: ${stepName}`);
  const runIndex = lines.findIndex((line, i) => i > stepIndex && line.trim() === "run: |");
  if (runIndex < 0) throw new Error(`run block not found for: ${stepName}`);
  const runIndent = lines[runIndex].search(/\S/);
  const body: string[] = [];
  for (const line of lines.slice(runIndex + 1)) {
    if (line.trim() !== "" && line.search(/\S/) <= runIndent) break;
    body.push(line);
  }
  const indent = Math.min(...body.filter((l) => l.trim() !== "").map((l) => l.search(/\S/)));
  return body.map((l) => l.slice(indent)).join("\n");
}

interface Bucket {
  /** Object keys in the bucket. */
  keys?: string[];
  /** Version that `manifest.json` of the bucket names; none when absent. */
  latest?: string;
  /** The listing itself fails: credentials, endpoint or network. */
  broken?: boolean;
}

function run(bucket: Bucket, { version = VERSION, prerelease = true } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "docs-state-"));
  tmpDirs.push(dir);

  // The payload as the publish job uploads it: a manifest and the kinds.
  for (const key of KEYS) {
    const file = path.join(
      dir,
      "docs-dist",
      key.replace("middag-react/", "").replace(VERSION, version),
    );
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, "x");
  }
  writeFileSync(path.join(dir, "docs-dist/manifest.json"), JSON.stringify({ latest: version }));

  const remote = path.join(dir, "keys");
  writeFileSync(remote, (bucket.keys ?? []).join("\n"));

  mkdirSync(path.join(dir, "bin"));
  const aws = path.join(dir, "bin/aws");
  writeFileSync(
    aws,
    `#!/usr/bin/env bash
${bucket.broken ? "echo 'AccessDenied' >&2; exit 254" : ""}
if [ "$1 $2" = "s3api list-objects-v2" ]; then
  while [ $# -gt 0 ]; do [ "$1" = "--prefix" ] && prefix=$2; shift; done
  jq -Rn --arg p "$prefix" '[inputs | select(startswith($p))] | if length == 0 then null else . end' "${remote}"
elif [ "$1 $2" = "s3 cp" ]; then
  ${bucket.latest ? `echo '{"latest":"${bucket.latest}"}'` : "echo 'Not Found' >&2; exit 1"}
else
  exit 2
fi
`,
  );
  chmodSync(aws, 0o755);

  const output = path.join(dir, "output");
  writeFileSync(output, "");
  const script = extractStepScript(readFileSync(WORKFLOW, "utf8"), STEP_NAME);
  // Same shell flags as a GitHub Actions `run:` step.
  const result = spawnSync("bash", ["--noprofile", "--norc", "-eo", "pipefail", "-c", script], {
    cwd: dir,
    encoding: "utf8",
    env: {
      PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
      GITHUB_OUTPUT: output,
      BUCKET: "bucket",
      ENDPOINT: "https://store.example",
      PRERELEASE: String(prerelease),
    },
  });
  return {
    status: result.status,
    published: readFileSync(output, "utf8").includes("published=true"),
    log: result.stdout + result.stderr,
  };
}

const hasJq = spawnSync("jq", ["--version"]).status === 0;

describe.skipIf(!hasJq && !process.env.CI)("release: are the docs already published?", () => {
  it("publishes a version the bucket does not have", () => {
    const other = KEYS.map((key) => key.replace(VERSION, "9.9.8"));

    expect(run({ keys: other })).toMatchObject({ status: 0, published: false });
    expect(run({})).toMatchObject({ status: 0, published: false });
  });

  it("skips a version whose every file is there", () => {
    expect(run({ keys: KEYS })).toMatchObject({ status: 0, published: true });
  });

  it("fails on a version that is only partly there", () => {
    const result = run({ keys: KEYS.slice(0, 2) });

    expect(result).toMatchObject({ published: false });
    expect(result.status).not.toBe(0);
    expect(result.log).toContain("only partly");
  });

  it("fails when the bucket cannot be listed", () => {
    const result = run({ broken: true });

    expect(result.status).not.toBe(0);
    expect(result.published).toBe(false);
  });

  it("asks a stable version for the manifest too, which is written last", () => {
    const keys = KEYS.map((key) => key.replace(VERSION, "9.9.9"));
    const stable = { version: "9.9.9", prerelease: false };

    expect(run({ keys, latest: "9.9.9" }, stable)).toMatchObject({ status: 0, published: true });
    expect(run({ keys, latest: "9.9.8" }, stable).status).not.toBe(0);
    expect(run({ keys }, stable).status).not.toBe(0);
  });

  it("asks only when the release was started by hand, and gates the publication on it", () => {
    const workflow = readFileSync(WORKFLOW, "utf8");

    expect(workflow).toMatch(
      /- name: Compare the version with the bucket\n\s+id: bucket\n\s+if: github\.event_name == 'workflow_dispatch'/,
    );
    expect(workflow).toMatch(/needs: \[publish, docs-state\]\n\s+if: needs\.docs-state/);
  });

  it("is a script that bash accepts", () => {
    const script = extractStepScript(readFileSync(WORKFLOW, "utf8"), STEP_NAME);

    expect(() => execFileSync("bash", ["-n", "-c", script])).not.toThrow();
  });
});
