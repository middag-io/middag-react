// @vitest-environment node
/**
 * A portal that forgets its container is a regression, not a style issue.
 *
 * Passing the container at 28 call sites fixes the portals that exist today.
 * This guard is what makes the fix hold: the next primitive someone adds
 * cannot reach document.body without failing the suite. It is also what lets
 * the consuming plugin delete its MutationObserver with proof instead of hope.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fg from "fast-glob";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Portals that mount OUTSIDE the app root on purpose. HostSlot renders into
 * the host page (Moodle's own regions); forcing it inward would break the
 * integration it exists for.
 */
const OUTWARD_PORTALS = ["src/engine/HostSlot.tsx"];

export interface Violation {
  line: number;
  snippet: string;
}

/**
 * A vendor portal opened directly, with no container, or a createPortal with a
 * target other than ours.
 *
 * The library's own `<XPortal>` wrappers are the sanctioned path: they default
 * the container, so using one is correct and is not flagged. What this catches
 * is a primitive opened raw — `<DialogPrimitive.Portal>` — which is how all
 * 25 of the original leaks were written.
 */
export function scanSource(source: string): Violation[] {
  const out: Violation[] = [];
  const lines = source.split("\n");

  lines.forEach((line, i) => {
    const jsx = /<[A-Za-z]+Primitive\.Portal(\s|>|$)/.exec(line);
    if (jsx && !/container=/.test(line)) {
      // The wrapper's own definition destructures `container` on a later line.
      const window = lines.slice(i, i + 6).join("\n");
      if (!/container\s*[=:]/.test(window)) {
        out.push({ line: i + 1, snippet: line.trim() });
      }
    }

    if (/createPortal\(/.test(line)) {
      const window = lines.slice(i, i + 20).join("\n");
      if (!/getPortalContainer\(\)/.test(window)) {
        out.push({ line: i + 1, snippet: line.trim() });
      }
    }
  });

  return out;
}

function sourceFiles(): string[] {
  return fg.sync("src/**/*.tsx", { cwd: ROOT, absolute: false });
}

describe("portal guard", () => {
  it("catches a portal that forgets the container", () => {
    expect(scanSource(`<DialogPrimitive.Portal>x</DialogPrimitive.Portal>`)).toHaveLength(1);
    expect(scanSource(`createPortal(<X />, document.body)`)).toHaveLength(1);
  });

  it("accepts a portal that passes the container", () => {
    expect(scanSource(`<DialogPrimitive.Portal container={container} />`)).toHaveLength(0);
    expect(scanSource(`createPortal(<X />,\n  getPortalContainer(),\n)`)).toHaveLength(0);
  });

  it("every portal in src passes a container, except the outward one", () => {
    const offenders: string[] = [];

    for (const file of sourceFiles()) {
      if (OUTWARD_PORTALS.includes(file)) continue;
      const found = scanSource(readFileSync(path.join(ROOT, file), "utf8"));
      for (const v of found) offenders.push(`${file}:${v.line}  ${v.snippet}`);
    }

    expect(offenders).toEqual([]);
  });

  it("exempts the outward portal and nothing else", () => {
    expect(OUTWARD_PORTALS).toEqual(["src/engine/HostSlot.tsx"]);
    // The exemption must be load-bearing: HostSlot really does portal outward.
    const src = readFileSync(path.join(ROOT, "src/engine/HostSlot.tsx"), "utf8");
    expect(scanSource(src).length).toBeGreaterThan(0);
  });
});
