// @vitest-environment node
/**
 * panelRecordOf and panelSourceForRow — the two decisions every surface shares
 * when it opens a `panel` action (UI-006).
 */

import { describe, expect, it } from "vitest";

import { panelRecordOf, panelSourceForRow } from "@/lib/actions/panel-record";
import { resolveActionTarget } from "@/lib/actions/resolve-action-target";

const panel = (extra: Record<string, unknown> = {}) =>
  resolveActionTarget({ target: { kind: "panel", ...extra } });

describe("panelRecordOf", () => {
  it("takes the record the target names, on any surface", () => {
    expect(panelRecordOf(panel({ entity: { type: "task", id: 42 } }))).toEqual({
      type: "task",
      id: 42,
    });
  });

  it("prefers the target's record to the one the surface offers", () => {
    expect(panelRecordOf(panel({ entity: { type: "task", id: 42 } }), 7)).toEqual({
      type: "task",
      id: 42,
    });
  });

  it("falls back to the surface identity, with no type to name", () => {
    expect(panelRecordOf(panel(), 7)).toEqual({ id: 7 });
    expect(panelRecordOf(panel(), "abc")).toEqual({ id: "abc" });
  });

  it("opens with no record when neither says one", () => {
    expect(panelRecordOf(panel())).toBeNull();
    expect(panelRecordOf(panel(), null)).toBeNull();
  });

  /**
   * A row whose key field is missing arrives as `undefined`, and an empty
   * string is not an id either. Both used to reach the URL as "undefined" and
   * "", which fetch a route that cannot exist.
   */
  it("treats a missing or empty surface id as no record", () => {
    expect(panelRecordOf(panel(), undefined)).toBeNull();
    expect(panelRecordOf(panel(), "")).toBeNull();
    expect(panelRecordOf(panel(), Number.NaN)).toBeNull();
    expect(panelRecordOf(panel(), { id: 1 })).toBeNull();
  });
});

describe("panelSourceForRow", () => {
  const row = { id: 7, slug: "first-task", owner: "ada" };

  it("is nothing when the target carries no URLs", () => {
    expect(panelSourceForRow(undefined, row)).toBeUndefined();
  });

  it("fills {field} from the row, in both URLs", () => {
    expect(
      panelSourceForRow(
        { endpoint: "/{owner}/tasks/{slug}/edit", submitEndpoint: "/{owner}/tasks/{slug}" },
        row,
      ),
    ).toEqual({
      endpoint: "/ada/tasks/first-task/edit",
      submitEndpoint: "/ada/tasks/first-task",
    });
  });

  /**
   * `{id}` is the record of the opening, not a row field: the panel fills it
   * when it fetches, after the record is decided. Interpolating it here would
   * use the row's `id` column even when the target names another record.
   */
  it("leaves {id} alone for the panel to fill", () => {
    expect(panelSourceForRow({ endpoint: "/tasks/{id}/edit" }, row)).toEqual({
      endpoint: "/tasks/{id}/edit",
    });
  });

  it("keeps the save method as it is", () => {
    expect(panelSourceForRow({ endpoint: "/tasks/{id}", submitMethod: "patch" }, row)).toEqual({
      endpoint: "/tasks/{id}",
      submitMethod: "patch",
    });
  });
});

describe("resolveActionTarget, panel branch", () => {
  it("carries no record and no source when the target carries none", () => {
    const target = panel({ size: "lg" });

    expect(target).toEqual({
      kind: "panel",
      url: "",
      method: "get",
      external: false,
      size: "lg",
    });
  });

  it("carries the URLs the target declares", () => {
    expect(
      panel({ endpoint: "/tasks/new", submitEndpoint: "/tasks", submitMethod: "post" }).source,
    ).toEqual({ endpoint: "/tasks/new", submitEndpoint: "/tasks", submitMethod: "post" });
  });

  /** `submitEndpoint` without `endpoint` is refused by the PHP value object. */
  it("ignores a submit URL that arrives without an endpoint", () => {
    expect(panel({ submitEndpoint: "/tasks" }).source).toBeUndefined();
  });
});
