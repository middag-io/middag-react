/**
 * resolveActionTarget — adapter-seam normalization (Phase 0).
 *
 * Verifies both the legacy flat shape (href + method) and the canonical
 * discriminated `target` shape collapse to the same normalized target.
 */

import { describe, expect, it } from "vitest";

import {
  isNavigationTarget,
  resolveActionTarget,
  type ResolvableAction,
} from "@/lib/actions/resolve-action-target";

describe("resolveActionTarget — legacy flat shape", () => {
  it("treats a missing method as a GET link", () => {
    const r = resolveActionTarget({ href: "/courses" });
    expect(r).toEqual({ kind: "link", url: "/courses", method: "get", external: false });
  });

  it("treats an explicit get method as a link", () => {
    const r = resolveActionTarget({ href: "/courses", method: "get" });
    expect(r.kind).toBe("link");
    expect(r.method).toBe("get");
  });

  it("treats post/put/patch/delete as a request", () => {
    for (const method of ["post", "put", "patch", "delete"] as const) {
      const r = resolveActionTarget({ href: "/courses/1", method });
      expect(r.kind).toBe("request");
      expect(r.method).toBe(method);
      expect(r.url).toBe("/courses/1");
    }
  });

  it("falls back to GET link for an unknown method string", () => {
    const r = resolveActionTarget({ href: "/x", method: "options" });
    expect(r.kind).toBe("link");
    expect(r.method).toBe("get");
  });

  it("preserves {placeholder} tokens in the url (no interpolation)", () => {
    const r = resolveActionTarget({ href: "/courses/{id}/edit", method: "put" });
    expect(r.url).toBe("/courses/{id}/edit");
  });

  it("yields an empty url when href is absent", () => {
    const r = resolveActionTarget({ method: "post" });
    expect(r.url).toBe("");
    expect(r.kind).toBe("request");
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
    const r = resolveActionTarget({ target: { kind: "request", endpoint: "/api/run" } });
    expect(r.method).toBe("post");
  });

  it("prefers target over legacy flat fields when both are present", () => {
    const r = resolveActionTarget({
      href: "/legacy",
      method: "delete",
      target: { kind: "link", href: "/canonical" },
    });
    expect(r.kind).toBe("link");
    expect(r.url).toBe("/canonical");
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
    expect(isNavigationTarget(resolveActionTarget({ href: "/x" }))).toBe(true);
    expect(isNavigationTarget(resolveActionTarget({ target: { kind: "link", href: "/x" } }))).toBe(
      true,
    );
    expect(isNavigationTarget(resolveActionTarget({ href: "/x", method: "post" }))).toBe(false);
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
    expect(resolveActionTarget({ target: { kind: "modal" } }).blocks).toEqual([]);
  });

  it("is not a navigation target", () => {
    // A modal does not leave the page, so anything that guards navigation on
    // this helper must not treat it as one.
    expect(isNavigationTarget(resolveActionTarget({ target: { kind: "modal", blocks: [] } }))).toBe(
      false,
    );
  });
});
