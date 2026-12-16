/**
 * Golden PHP-payload fixtures for the PageContract wire schema.
 *
 * These mirror what middag-php-ui emits end-to-end (envelope + page meta +
 * multi-block layout) and lock four things the prior suite did not cover:
 *  - a realistic full contract validates clean (regression anchor).
 *  - invalid data NESTED inside the layout/blocks is actually rejected,
 *          with the error path pointing at the offending location.
 *  - parsing preserves the known nested shape (no silent drop/mangle).
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { pageContractSchema, validatePageContract } from "@/contracts/page-contract-schema";

/**
 * The mirrored wire schema, read straight from the file the codegen consumes.
 *
 * The generated Zod schemas are deliberately lenient on unknown keys — their
 * own header says so — because a client that refuses an unknown key cannot
 * read a page from a newer server. That leniency is right at runtime and
 * wrong here: a golden fixture exists to say what middag-php-ui emits, and a
 * key the schema does not declare is a fixture that stopped saying it.
 */
const wireSchema = JSON.parse(
  readFileSync(resolve(process.cwd(), "packages/contracts/schema/page-props.json"), "utf8"),
) as {
  $defs: Record<string, { additionalProperties?: boolean; properties?: Record<string, unknown> }>;
};

/** The keys a `$def` declares, or null when the schema leaves it open. */
function declaredKeys(def: string): Set<string> | null {
  const node = wireSchema.$defs[def];
  if (!node || node.additionalProperties !== false) return null;
  return new Set(Object.keys(node.properties ?? {}));
}

/** Every key of `value` that a closed `$def` does not declare, as `Def.key`. */
function undeclared(value: unknown, def: string): string[] {
  const allowed = declaredKeys(def);
  if (!allowed || typeof value !== "object" || value === null) return [];
  return Object.keys(value as Record<string, unknown>)
    .filter((key) => !allowed.has(key))
    .map((key) => `${def}.${key}`);
}

/**
 * Walks a contract through the `$defs` the ui closes to extra keys.
 *
 * Only the closed ones: `PageMeta` and `PageProps` carry
 * `additionalProperties: true` on purpose, so a host merging its own keys
 * there is the contract working, not drifting.
 */
function keysTheUiDoesNotEmit(contract: Record<string, unknown>): string[] {
  const found = [...undeclared(contract, "PageContract")];

  const layout = contract.layout as Record<string, unknown> | undefined;
  if (layout) {
    found.push(...undeclared(layout, "LayoutDescriptor"));
    const regions = (layout.regions ?? {}) as Record<string, unknown[]>;
    for (const blocks of Object.values(regions)) {
      for (const block of blocks ?? []) found.push(...undeclared(block, "BlockDescriptor"));
    }
  }

  if (contract.navigation) found.push(...undeclared(contract.navigation, "NavigationTree"));

  return found;
}

// A realistic PHP-emitted contract: product shell, dashboard layout with two
// regions, page meta with breadcrumbs + actions, and a navigation tree.
const goldenContract = {
  version: "2" as const,
  shell: "product",
  page: {
    key: "connectors.index",
    title: "Connectors",
    meta: {
      breadcrumbs: [{ label: "Home", href: "/" }, { label: "Connectors" }],
      actions: [
        {
          id: "create",
          label: "New connector",
          target: { kind: "link", href: "/admin/connectors/create" },
          intent: "primary",
        },
      ],
    },
  },
  // No `navigation` here: the wire schema hangs NavigationTree off SharedProps,
  // which travels beside the contract, and PageContract is closed to extra keys.
  // The fixture used to carry one, which is the drift the fidelity test above
  // now catches.
  layout: {
    template: "dashboard",
    regions: {
      header: [
        { type: "metric_card", key: "kpi-total", data: { value: 128, label: "Total" } },
        { type: "metric_card", key: "kpi-active", data: { value: "92%", label: "Active" } },
      ],
      content: [
        {
          type: "status_strip",
          key: "health",
          data: {
            items: [{ key: "uptime", label: "Uptime", value: "99.9%", tone: "success" }],
          },
        },
        {
          type: "link_list",
          key: "docs",
          data: { items: [{ label: "Docs", href: "/docs", icon: "file-text" }] },
        },
      ],
    },
  },
};

describe("PageContract golden fixtures", () => {
  it("validates a full PHP-shaped contract clean", () => {
    expect(validatePageContract(goldenContract)).toBeNull();
  });

  it("validates with an empty content region", () => {
    const contract = {
      ...goldenContract,
      layout: { template: "stack", regions: { content: [] } },
    };
    expect(validatePageContract(contract)).toBeNull();
  });
});

describe("PageContract nested rejection", () => {
  it("rejects a block descriptor missing its key, pointing at the layout path", () => {
    const contract = {
      ...goldenContract,
      layout: {
        template: "stack",
        regions: { content: [{ type: "metric_card", data: { value: 1, label: "x" } }] },
      },
    };
    const errors = validatePageContract(contract);
    expect(errors).not.toBeNull();
    expect(errors!.some((e) => e.field.includes("layout"))).toBe(true);
  });

  it("rejects a block descriptor missing its type", () => {
    const contract = {
      ...goldenContract,
      layout: {
        template: "stack",
        regions: { content: [{ key: "m1", data: { value: 1, label: "x" } }] },
      },
    };
    expect(validatePageContract(contract)).not.toBeNull();
  });

  it("rejects a block action missing its id (typed Action[], not the opaque data blob)", () => {
    const contract = {
      ...goldenContract,
      layout: {
        template: "stack",
        regions: {
          content: [
            {
              type: "metric_card",
              key: "m1",
              data: { value: 1, label: "x" },
              // BlockDescriptor.actions is a typed Action[] (id required) — unlike
              // `data`, which is deliberately an opaque blob on the wire.
              actions: [
                { label: "Broken", target: { kind: "link", href: "/x" }, intent: "primary" },
              ],
            },
          ],
        },
      },
    };
    expect(validatePageContract(contract)).not.toBeNull();
  });
});

describe("PageContract golden fidelity", () => {
  it("the golden fixture carries no key middag-php-ui does not emit", () => {
    expect(keysTheUiDoesNotEmit(goldenContract)).toEqual([]);
  });

  it("fails on a key middag-php-ui does not emit, at every level the ui closes", () => {
    const regions = goldenContract.layout.regions as unknown as Record<string, unknown[]>;
    const [firstBlock] = regions.content;

    expect(keysTheUiDoesNotEmit({ ...goldenContract, notEmitted: 1 })).toEqual([
      "PageContract.notEmitted",
    ]);
    expect(
      keysTheUiDoesNotEmit({
        ...goldenContract,
        layout: { ...goldenContract.layout, notEmitted: 1 },
      }),
    ).toEqual(["LayoutDescriptor.notEmitted"]);
    expect(
      keysTheUiDoesNotEmit({
        ...goldenContract,
        layout: {
          ...goldenContract.layout,
          regions: { ...regions, content: [{ ...(firstBlock as object), notEmitted: 1 }] },
        },
      }),
    ).toEqual(["BlockDescriptor.notEmitted"]);
  });

  it("leaves the levels the ui opens alone: a host may merge its own page meta", () => {
    // PageMeta carries additionalProperties: true in the wire schema.
    expect(
      keysTheUiDoesNotEmit({
        ...goldenContract,
        page: { ...goldenContract.page, hostOwnKey: 1 },
      }),
    ).toEqual([]);
  });
});

describe("PageContract shape preservation", () => {
  it("preserves the nested block tree through parse (no silent drop)", () => {
    const parsed = pageContractSchema.parse(goldenContract) as typeof goldenContract;
    expect(parsed.page.title).toBe("Connectors");
    expect(parsed.layout.regions.header).toHaveLength(2);
    expect(parsed.layout.regions.content[0].key).toBe("health");
    // Block descriptors keep their type/key/data triple.
    expect(parsed.layout.regions.header[0]).toMatchObject({
      type: "metric_card",
      key: "kpi-total",
    });
  });
});
