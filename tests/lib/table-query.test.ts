import { describe, expect, it } from "vitest";

import {
  isTableParamName,
  readTableSearch,
  readTableState,
  tableHref,
} from "@/base/utils/table-query";

const HOST = { pathname: "/admin.php", search: "?page=acme&route=%2Ftickets" };

function query(href: string): URLSearchParams {
  return new URLSearchParams(href.split("?")[1] ?? "");
}

describe("table-query", () => {
  it("owns only the parameters nested under its key", () => {
    expect(isTableParamName("tickets[page]", "tickets")).toBe(true);
    expect(isTableParamName("tickets[filter][status][]", "tickets")).toBe(true);
    expect(isTableParamName("tickets", "tickets")).toBe(false);
    expect(isTableParamName("ticketsx[page]", "tickets")).toBe(false);
    expect(isTableParamName("agents[page]", "tickets")).toBe(false);
    expect(isTableParamName("page", "tickets")).toBe(false);
  });

  it("writes the full state under the key and keeps the host's parameters as they were", () => {
    const href = tableHref(HOST, "tickets", {
      page: 2,
      perPage: 25,
      sort: "subject",
      direction: "desc",
      search: "late",
      filters: { status: "open", tags: ["a", "b"] },
    });

    // The host's raw segments are copied, not re-serialised.
    expect(href.startsWith("/admin.php?page=acme&route=%2Ftickets&")).toBe(true);
    const q = query(href);
    expect(q.get("page")).toBe("acme");
    expect(q.get("route")).toBe("/tickets");
    expect(q.get("tickets[page]")).toBe("2");
    expect(q.get("tickets[per_page]")).toBe("25");
    expect(q.get("tickets[sort]")).toBe("subject");
    expect(q.get("tickets[direction]")).toBe("desc");
    expect(q.get("tickets[search]")).toBe("late");
    expect(q.get("tickets[filter][status]")).toBe("open");
    expect(q.getAll("tickets[filter][tags][]")).toEqual(["a", "b"]);
    expect(q.has("tickets[filter][tags]")).toBe(false);
  });

  it("omits every state without a value and always sends page and per_page", () => {
    const href = tableHref(HOST, "tickets", {
      page: 1,
      perPage: 10,
      search: "",
      filters: { status: "", tags: [] },
    });

    expect([...query(href).keys()]).toEqual([
      "page",
      "route",
      "tickets[page]",
      "tickets[per_page]",
    ]);
  });

  it("sends page and per_page even when the state carries neither", () => {
    // UI-004: "page and per_page are always sent". The test above claims that
    // in its name and then passes both explicitly, so the case that actually
    // breaks the contract — a state that omits them — was never exercised.
    const href = tableHref(HOST, "tickets", { perPage: 25, filters: {} });
    const q = query(href);

    expect(q.get("tickets[page]")).toBe("1");
    expect(q.get("tickets[per_page]")).toBe("25");
  });

  it("keeps the URL fragment", () => {
    // A deep link into a section (#billing) or an anchor the host page owns is
    // part of where the user is. Rebuilding the href from pathname + query
    // alone dropped it on every sort, page or filter change.
    const href = tableHref(
      { pathname: "/admin.php", search: "?page=acme", hash: "#billing" },
      "tickets",
      { page: 2, perPage: 10, filters: {} },
    );

    expect(href.endsWith("#billing")).toBe(true);
    expect(query(href).get("tickets[page]")).toBe("2");
  });

  it("replaces the key's parameters, literal or percent-encoded, and leaves another table's alone", () => {
    const href = tableHref(
      {
        pathname: "/admin.php",
        search:
          "?page=acme&tickets[page]=4&tickets%5Bsort%5D=subject&tickets%5bsearch%5d=old" +
          "&agents%5Bpage%5D=3&tickets%5Bfilter%5D%5Btags%5D%5B%5D=x",
      },
      "tickets",
      { page: 1, perPage: 10, filters: {} },
    );

    expect(href).toBe(
      "/admin.php?page=acme&agents%5Bpage%5D=3&tickets%5Bpage%5D=1&tickets%5Bper_page%5D=10",
    );
  });

  it("round-trips &, =, space and brackets in values as x-www-form-urlencoded", () => {
    const tricky = "a&b=c d[e]%";
    const href = tableHref(HOST, "tickets", {
      page: 1,
      perPage: 10,
      search: tricky,
      filters: { status: tricky, tags: [tricky, "plain"] },
    });

    expect(href).toContain("tickets%5Bsearch%5D=a%26b%3Dc+d%5Be%5D%25");
    const state = readTableState(href.slice(href.indexOf("?")), "tickets");
    expect(state.search).toBe(tricky);
    expect(state.filters).toEqual({ status: tricky, tags: [tricky, "plain"] });
  });

  it("reads the state under the key, literal or encoded, and ignores the top-level names", () => {
    const state = readTableState(
      "?page=acme&sort=name&search=top&per_page=50&filter%5Bstatus%5D=x" +
        "&tickets[page]=3&tickets%5Bper_page%5D=25&tickets[sort]=subject&tickets[direction]=desc" +
        "&tickets[search]=late&tickets[filter][status]=open" +
        "&tickets[filter][tags][]=a&tickets%5Bfilter%5D%5Btags%5D%5B%5D=b",
      "tickets",
    );

    expect(state).toEqual({
      page: 3,
      perPage: 25,
      sort: "subject",
      direction: "desc",
      search: "late",
      filters: { status: "open", tags: ["a", "b"] },
    });
  });

  it("reads the search under the key only, never the top-level ?search=", () => {
    expect(readTableSearch("?search=top", "tickets")).toBe("");
    expect(readTableSearch("?search=top&tickets%5Bsearch%5D=mine", "tickets")).toBe("mine");
    expect(readTableSearch("?agents[search]=theirs", "tickets")).toBe("");
  });
});
