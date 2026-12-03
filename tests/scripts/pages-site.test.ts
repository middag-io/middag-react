import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { buildPagesSite } from "../../scripts/build-pages-site.mjs";

const REPO = resolve(__dirname, "../..");
const ID_HOST = "https://ui-docs.middag.io/";

describe("build-pages-site", () => {
  const out = buildPagesSite(join(mkdtempSync(join(tmpdir(), "pages-site-")), "dist"), REPO);

  afterAll(() => rmSync(resolve(out, ".."), { recursive: true, force: true }));

  it("serves every wire schema at the path its $id promises", () => {
    const dir = join(REPO, "docs/public/schemas/ui/2");
    const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const schema = JSON.parse(readFileSync(join(dir, file), "utf8")) as { $id: string };
      expect(schema.$id.startsWith(ID_HOST)).toBe(true);
      const served = join(out, schema.$id.slice(ID_HOST.length));
      expect(existsSync(served), schema.$id).toBe(true);
      expect(readFileSync(served, "utf8")).toBe(readFileSync(join(dir, file), "utf8"));
    }
  });

  it("keeps the root schema URLs", () => {
    expect(existsSync(join(out, "schemas/manifest.json"))).toBe(true);
    expect(existsSync(join(out, "schemas/page-props.json"))).toBe(true);
  });

  it("redirects the former documentation pages to their sources", () => {
    const redirects = readFileSync(join(out, "_redirects"), "utf8");
    expect(redirects).toContain(
      "/authentication https://github.com/middag-io/middag-react/blob/main/docs/authentication.md 301",
    );
    expect(redirects).toContain(
      "/guides/providers https://github.com/middag-io/middag-react/blob/main/docs/guides/providers.md 301",
    );
    expect(redirects).not.toMatch(/^\/index /m);
    expect(redirects).not.toContain("/public/");
  });

  it("writes an index and lets browsers fetch the schemas", () => {
    expect(readFileSync(join(out, "index.html"), "utf8")).toContain(
      "/schemas/ui/2/page-props.json",
    );
    expect(readFileSync(join(out, "_headers"), "utf8")).toContain("Access-Control-Allow-Origin: *");
  });
});
