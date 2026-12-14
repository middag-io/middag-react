// @vitest-environment node
/**
 * A portal that forgets its container is a regression, not a style issue.
 *
 * Passing the container at 28 call sites fixes the portals that exist today.
 * This guard is what makes the fix hold: the next primitive someone adds
 * cannot reach document.body without failing the suite. It is also what lets
 * the consuming plugin delete its MutationObserver with proof instead of hope.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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

  /** Identifiers in this file that hold the sanctioned container. */
  const sanctioned = new Set<string>(["getPortalContainer()"]);
  for (const m of source.matchAll(/(?:const|let)\s+(\w+)\s*=\s*getPortalContainer\(\)/g)) {
    sanctioned.add(m[1]);
  }

  const isComment = (line: string): boolean => /^\s*(\/\/|\*|\/\*)/.test(line);

  /**
   * The parameter list of the function enclosing `index`, searching upwards.
   * A wrapper is only correct when it DEFAULTS the container; one that merely
   * forwards `container` leaves every portal it opens on document.body.
   */
  function enclosingParams(index: number): string {
    for (let i = index; i >= 0 && index - i < 40; i--) {
      if (/^\s*(export\s+)?function\s+\w+\s*[(<]/.test(lines[i])) {
        return lines.slice(i, index + 1).join("\n");
      }
    }
    return "";
  }

  /** The second argument of the createPortal( call opening at `index`. */
  function secondArg(index: number): string {
    const text = lines.slice(index).join("\n");
    const open = text.indexOf("createPortal(") + "createPortal(".length;
    let depth = 0;
    for (let i = open; i < text.length; i++) {
      const c = text[i];
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) {
        if (depth === 0) break;
        depth--;
      } else if (c === "," && depth === 0) {
        // Balanced read of the next argument: splitting on ")" would turn
        // getPortalContainer() into getPortalContainer and flag correct code.
        let d = 0;
        for (let j = i + 1; j < text.length; j++) {
          const k = text[j];
          if ("([{".includes(k)) d++;
          else if (")]}".includes(k)) {
            if (d === 0) return text.slice(i + 1, j).trim();
            d--;
          } else if (k === "," && d === 0) {
            return text.slice(i + 1, j).trim();
          }
        }
        return text.slice(i + 1).trim();
      }
    }
    return "";
  }

  lines.forEach((line, i) => {
    if (isComment(line)) return;

    if (/<[A-Za-z]+Primitive\.Portal(\s|>|$)/.test(line)) {
      const ownDefault = /container=\{getPortalContainer\(\)\}/.test(line);
      const wrapperDefaults = /container\s*=\s*getPortalContainer\(\)/.test(enclosingParams(i));
      if (!ownDefault && !wrapperDefaults) out.push({ line: i + 1, snippet: line.trim() });
    }

    if (/createPortal\(/.test(line)) {
      const arg = secondArg(i).replace(/[;\s]+$/, "");
      if (!sanctioned.has(arg)) out.push({ line: i + 1, snippet: line.trim() });
    }
  });

  return out;
}

/** Every .tsx under src/, relative to the repo root. node:fs, so the guard
 *  does not hang on a package that is only a hoisted transitive today. */
function sourceFiles(dir = "src"): string[] {
  const out: string[] = [];
  for (const e of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...sourceFiles(rel));
    else if (e.name.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

describe("portal guard", () => {
  it("catches a portal that forgets the container", () => {
    expect(scanSource(`<DialogPrimitive.Portal>x</DialogPrimitive.Portal>`)).toHaveLength(1);
    expect(scanSource(`createPortal(<X />, document.body)`)).toHaveLength(1);
  });

  it("catches a wrapper that forwards container without defaulting it", () => {
    // The likeliest future leak: copy an existing wrapper, drop the default.
    // Every portal it opens lands on document.body, and a guard that only
    // looks for the string `container=` waves it through.
    expect(
      scanSource(`function FooPortal({ container, ...props }: P) {
  return <FooPrimitive.Portal container={container} {...props} />;
}`),
    ).toHaveLength(1);
  });

  it("catches a container that is not ours", () => {
    expect(scanSource(`<FooPrimitive.Portal container={document.body} />`)).toHaveLength(1);
  });

  it("does not excuse a bad createPortal because a later one is correct", () => {
    expect(
      scanSource(`createPortal(a, document.body);
const x = 1;
createPortal(b, getPortalContainer());`),
    ).toHaveLength(1);
  });

  it("ignores createPortal written in a comment", () => {
    expect(scanSource(`// createPortal( is mentioned here only in prose`)).toHaveLength(0);
  });

  it("accepts a portal that defaults the container", () => {
    expect(scanSource(`<DialogPrimitive.Portal container={getPortalContainer()} />`)).toHaveLength(
      0,
    );
    expect(
      scanSource(`function DialogPortal({
  container = getPortalContainer(),
  ...props
}: P) {
  return <DialogPrimitive.Portal container={container} {...props} />;
}`),
    ).toHaveLength(0);
    expect(scanSource(`createPortal(<X />,\n  getPortalContainer(),\n)`)).toHaveLength(0);
    expect(
      scanSource(
        `const portalContainer = getPortalContainer();\ncreatePortal(<X />, portalContainer)`,
      ),
    ).toHaveLength(0);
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
