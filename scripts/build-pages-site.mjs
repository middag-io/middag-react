#!/usr/bin/env node
/**
 * build-pages-site.mjs — assemble the static site served at ui-docs.middag.io
 * (Cloudflare Pages project middag-react-docs) into `.pages-dist/`.
 *
 * The site holds no rendered documentation. It serves:
 *   - docs/public/** as is, so every schema answers at the URL its `$id`
 *     promises (/schemas/ui/2/*.json) and at the older root URLs
 *     (/schemas/*.json), which consumers may still reference;
 *   - an index.html that points to the documentation hub and to npm;
 *   - `_redirects` from the paths of the former documentation site
 *     (/authentication, /guides/providers, ...) to the Markdown sources of
 *     the same pages on GitHub, so links in error messages and READMEs keep
 *     working;
 *   - `_headers` that let a browser fetch the schemas cross-origin.
 *
 * The deploy itself is done by .github/workflows/docs-site.yml through the
 * cloudflare-pages-deploy component of middag-io/actions.
 */
import { cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_BLOB = "https://github.com/middag-io/middag-react/blob/main";
const HUB = "https://docs.middag.dev/framework/explanation/ui/overview";
const NPM = "https://www.npmjs.com/package/@middag-io/react";
const REPO = "https://github.com/middag-io/middag-react";

/** Markdown pages of docs/, as site paths without extension (index excluded). */
export function formerPagePaths(docsDir) {
  const pages = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      const rel = relative(docsDir, path).split(sep).join("/");
      if (rel === "public" || name.startsWith(".")) continue;
      if (statSync(path).isDirectory()) {
        walk(path);
      } else if (name.endsWith(".md") && rel !== "index.md") {
        pages.push(rel.slice(0, -".md".length));
      }
    }
  };
  walk(docsDir);
  return pages;
}

export function redirectsFile(pages) {
  const lines = [];
  for (const page of pages) {
    const target = `${SOURCE_BLOB}/docs/${page}.md`;
    lines.push(`/${page} ${target} 301`);
    lines.push(`/${page}.html ${target} 301`);
  }
  return lines.join("\n") + "\n";
}

export const HEADERS = `/schemas/*
  Access-Control-Allow-Origin: *
`;

export const INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>@middag-io/react</title>
  </head>
  <body>
    <main>
      <h1>@middag-io/react</h1>
      <p>This host serves the JSON Schemas of the MIDDAG UI wire contract at the URLs of their <code>$id</code>, for example <a href="/schemas/ui/2/page-props.json">/schemas/ui/2/page-props.json</a>. The list is in <a href="/schemas/manifest.json">/schemas/manifest.json</a>.</p>
      <ul>
        <li>Documentation: <a href="${HUB}">${HUB}</a></li>
        <li>Package: <a href="${NPM}">${NPM}</a></li>
        <li>Source: <a href="${REPO}">${REPO}</a></li>
      </ul>
    </main>
  </body>
</html>
`;

export function buildPagesSite(outDir, root = ROOT) {
  const docsDir = join(root, "docs");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(docsDir, "public"), outDir, { recursive: true });
  writeFileSync(join(outDir, "index.html"), INDEX_HTML);
  writeFileSync(join(outDir, "_redirects"), redirectsFile(formerPagePaths(docsDir)));
  writeFileSync(join(outDir, "_headers"), HEADERS);
  return outDir;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = buildPagesSite(join(ROOT, ".pages-dist"));
  console.log(`[pages-site] ${relative(ROOT, out)}`);
}
