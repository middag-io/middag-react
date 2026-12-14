/**
 * Query-string state of a server-mode table, nested under its block key.
 *
 * A table whose block key is `<key>` owns `<key>[page]`, `<key>[per_page]`,
 * `<key>[sort]`, `<key>[direction]`, `<key>[search]`, `<key>[filter][<field>]`
 * and, for a multiselect, `<key>[filter][<field>][]` once per value. Every
 * other parameter of the page URL belongs to the host and is kept as it is.
 * There is no fallback to top-level `page`, `sort`, `search`, ...: those names
 * collide with the host (WordPress reads `page` for its admin screen).
 */

export type TableFilterValue = string | string[];

export interface TableQueryState {
  /** 1-based page. */
  page?: number;
  perPage?: number;
  sort?: string;
  direction?: "asc" | "desc";
  search?: string;
  filters: Record<string, TableFilterValue>;
}

/** Whether a decoded query parameter name belongs to the table with this key. */
export function isTableParamName(name: string, key: string): boolean {
  return name.startsWith(`${key}[`);
}

function decodeComponent(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return raw;
  }
}

function toInt(value: string): number | undefined {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : undefined;
}

/** Reads the table's state under `key`; brackets may be literal or %5B/%5D. */
export function readTableState(search: string, key: string): TableQueryState {
  const state: TableQueryState = { filters: {} };
  const filterPrefix = `${key}[filter][`;

  new URLSearchParams(search).forEach((value, name) => {
    if (!isTableParamName(name, key)) return;
    if (name.startsWith(filterPrefix)) {
      const rest = name.slice(filterPrefix.length);
      if (rest.endsWith("][]")) {
        const field = rest.slice(0, -3);
        const current = state.filters[field];
        state.filters[field] = Array.isArray(current) ? [...current, value] : [value];
      } else if (rest.endsWith("]")) {
        state.filters[rest.slice(0, -1)] = value;
      }
      return;
    }
    switch (name.slice(key.length)) {
      case "[page]":
        state.page = toInt(value);
        break;
      case "[per_page]":
        state.perPage = toInt(value);
        break;
      case "[sort]":
        state.sort = value;
        break;
      case "[direction]":
        if (value === "asc" || value === "desc") state.direction = value;
        break;
      case "[search]":
        state.search = value;
        break;
    }
  });

  return state;
}

/** The table's search under `key`, or "" when absent. */
export function readTableSearch(search: string, key: string): string {
  return readTableState(search, key).search ?? "";
}

/**
 * The table's state as query entries. A state without a value (no search, no
 * sort, a cleared filter, an empty multiselect) is left out: absent = unset.
 *
 * `page` and `per_page` are the exception — UI-004 says both go on every
 * request, so the reader can clamp them without guessing what the client
 * meant. `page` falls back to 1, the first page. `per_page` has no safe
 * default here: inventing a page size would be data this module does not
 * have, so the caller supplies it (DenseTableBlock falls back to the page
 * size the table is showing).
 */
export function tableQueryEntries(key: string, state: TableQueryState): Array<[string, string]> {
  const entries: Array<[string, string]> = [];
  entries.push([`${key}[page]`, String(state.page ?? 1)]);
  if (state.perPage !== undefined) entries.push([`${key}[per_page]`, String(state.perPage)]);
  if (state.sort) {
    entries.push([`${key}[sort]`, state.sort]);
    entries.push([`${key}[direction]`, state.direction ?? "asc"]);
  }
  if (state.search) entries.push([`${key}[search]`, state.search]);
  for (const [field, value] of Object.entries(state.filters)) {
    if (Array.isArray(value)) {
      for (const item of value) entries.push([`${key}[filter][${field}][]`, item]);
    } else if (value !== "") {
      entries.push([`${key}[filter][${field}]`, value]);
    }
  }
  return entries;
}

/**
 * The href that carries `state` for the table `key`: the current path, every
 * parameter that is not the table's copied verbatim, then the table's state
 * encoded as application/x-www-form-urlencoded.
 */
export function tableHref(
  location: { pathname: string; search: string; hash?: string },
  key: string,
  state: TableQueryState,
): string {
  const kept = location.search
    .replace(/^\?/, "")
    .split("&")
    .filter((segment) => {
      if (segment === "") return false;
      const eq = segment.indexOf("=");
      const name = decodeComponent(eq === -1 ? segment : segment.slice(0, eq));
      return !isTableParamName(name, key);
    });
  const own = new URLSearchParams(tableQueryEntries(key, state)).toString();
  const query = [...kept, ...(own ? [own] : [])].join("&");
  // The fragment is part of where the user is — a section deep link, an anchor
  // the host page owns. Rebuilding from pathname + query alone dropped it on
  // every table change.
  return location.pathname + (query ? `?${query}` : "") + (location.hash ?? "");
}
