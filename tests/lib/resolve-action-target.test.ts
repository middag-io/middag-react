/**
 * resolveActionTarget — the `target` of an action as the one shape every
 * surface runs.
 */

import { describe, expect, it } from "vitest";

import {
  isNavigationTarget,
  resolveActionTarget,
  type ResolvableAction,
} from "@/lib/actions/resolve-action-target";

describe("resolveActionTarget — no target", () => {
  const empty = { kind: "link", url: "", method: "get", external: false };

  it("does not read `href` and `method` loose on the action", () => {
    const loose = { href: "/courses/1", method: "delete" } as ResolvableAction;
    expect(resolveActionTarget(loose)).toEqual(empty);
  });

  it("does not read `href` in the place of the `endpoint` of a request", () => {
    const r = resolveActionTarget({
      target: { kind: "request", href: "/courses/1", method: "post" },
    } as unknown as ResolvableAction);
    expect(r.url).toBe("");
  });

  it("resolves a kind it does not know to an empty link", () => {
    const route = { target: { kind: "route", route: "stores.edit" } };
    expect(resolveActionTarget(route as unknown as ResolvableAction)).toEqual(empty);
  });
});

describe("resolveActionTarget — canonical target shape", () => {
  it("resolves a link target", () => {
    const action: ResolvableAction = { target: { kind: "link", href: "/docs", external: true } };
    const r = resolveActionTarget(action);
    expect(r).toEqual({ kind: "link", url: "/docs", method: "get", external: true });
  });

  it("defaults external to false for a link target", () => {
    const r = resolveActionTarget({ target: { kind: "link", href: "/docs" } });
    expect(r.external).toBe(false);
  });

  it("has no route kind: the host resolved the route to a URL, so it arrives as a link", () => {
    const r = resolveActionTarget({
      target: { kind: "route", route: "course.show" } as never,
    });
    // An unknown kind falls through to the legacy flat read, which derives a
    // link from the absent method — never a "route" target.
    expect(r.kind).not.toBe("route");
  });

  it("resolves a request target with explicit method", () => {
    const r = resolveActionTarget({
      target: { kind: "request", endpoint: "/api/sync", method: "patch" },
    });
    expect(r).toEqual({ kind: "request", url: "/api/sync", method: "patch", external: false });
  });

  it("defaults a request target method to post", () => {
    const bare = { target: { kind: "request", endpoint: "/api/run" } };
    const r = resolveActionTarget(bare as unknown as ResolvableAction);
    expect(r.method).toBe("post");
  });
});

describe("resolveActionTarget — panel kind", () => {
  it("resolves a panel target to a no-url, non-navigation GET", () => {
    const r = resolveActionTarget({ target: { kind: "panel" } });
    expect(r).toEqual({ kind: "panel", url: "", method: "get", external: false });
  });

  it("carries the panel size so it can prevail over the page drawer width", () => {
    const r = resolveActionTarget({ target: { kind: "panel", size: "xl" } });
    expect(r.size).toBe("xl");
  });

  it("is not a navigation target (the shell opens the drawer, no route change)", () => {
    const r = resolveActionTarget({ target: { kind: "panel" } });
    expect(isNavigationTarget(r)).toBe(false);
  });
});

describe("isNavigationTarget", () => {
  it("is true for a link, false for a request", () => {
    expect(isNavigationTarget(resolveActionTarget({ target: { kind: "link", href: "/x" } }))).toBe(
      true,
    );
    expect(
      isNavigationTarget(
        resolveActionTarget({ target: { kind: "request", endpoint: "/x", method: "post" } }),
      ),
    ).toBe(false);
  });
});

describe("resolveActionTarget — modal", () => {
  it("carries the body instead of a destination", () => {
    const blocks = [{ type: "markdown_panel", key: "guide", data: { content: "# Guide" } }];

    const r = resolveActionTarget({ target: { kind: "modal", blocks } });

    expect(r.kind).toBe("modal");
    expect(r.blocks).toEqual(blocks);
    // Nothing to navigate to: a caller that treats an empty url as a
    // destination would otherwise send the reader to the current page.
    expect(r.url).toBe("");
    expect(r.external).toBe(false);
  });

  it("passes the title and size through untouched", () => {
    const r = resolveActionTarget({
      target: { kind: "modal", blocks: [], title: "Quick guide", size: "lg" },
    });

    expect(r.title).toBe("Quick guide");
    expect(r.size).toBe("lg");
  });

  it("defaults the body to empty rather than undefined", () => {
    const bare = { target: { kind: "modal" } } as unknown as ResolvableAction;
    expect(resolveActionTarget(bare).blocks).toEqual([]);
  });

  it("is not a navigation target", () => {
    // A modal does not leave the page, so anything that guards navigation on
    // this helper must not treat it as one.
    expect(isNavigationTarget(resolveActionTarget({ target: { kind: "modal", blocks: [] } }))).toBe(
      false,
    );
  });
});
