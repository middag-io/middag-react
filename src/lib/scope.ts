/**
 * Plugin scope of this copy of the library (middag-react#252).
 *
 * Every plugin on a host page ships its own copy of the library, so module
 * state is per plugin. The mount element carries the scope in
 * `data-middag-scope` (written by the host adapter, the same value the
 * plugin passes to `cssIsolate({ scope })`); the portal container and the
 * appearance switch read it from here so they stay inside their own scope.
 *
 * `mountContract` registers its target. A host that calls `createRoot`
 * itself registers the mount element with `registerMountElement`.
 */

const ATTR = "data-middag-scope";

/** Same pattern as cssIsolate's `scope` option: the only values a build can produce. */
const VALID = /^[a-z0-9][a-z0-9_-]*$/;

/**
 * A scope read from the DOM, written by the host: interpolated into
 * selectors and ids, so anything a build could not produce is dropped.
 */
function valid(scope: string | null | undefined): string | undefined {
  if (!scope) return undefined;
  if (VALID.test(scope)) return scope;
  if (import.meta.env?.DEV) {
    console.warn(
      `[middag] ignoring ${ATTR}="${scope}": a scope is lowercase letters, digits, "_" or "-", as in cssIsolate({ scope }).`,
    );
  }
  return undefined;
}

let registered: string | undefined;
let warned = false;

/** The scope of an element: its own attribute, or the closest scoped ancestor's. */
export function scopeOf(el: Element | null | undefined): string | undefined {
  return valid(el?.closest(`[${ATTR}]`)?.getAttribute(ATTR));
}

/**
 * Record the element this copy of the library mounts into, so portals and
 * the appearance switch use its scope. Call it with the element passed to
 * `createRoot` when the host does not mount through `mountContract`.
 */
export function registerMountElement(el: Element): void {
  const scope = scopeOf(el);
  if (scope) {
    registered = scope;
  } else if (import.meta.env?.DEV) {
    console.warn(
      `[middag] registerMountElement: the mount element has no ${ATTR}; portals and the appearance switch are not scoped to a plugin.`,
    );
  }
}

/**
 * The scope of this copy of the library: the registered mount element's, or
 * the only scoped root on the page. With several scoped roots and nothing
 * registered, the first one wins and a warning names the fix (development
 * only). Undefined when the page has no scoped root (unscoped build).
 */
export function getMountScope(): string | undefined {
  if (registered) return registered;
  if (typeof document === "undefined") return undefined;
  const scopes = new Set<string>();
  document.querySelectorAll(`.middag-root[${ATTR}]:not([data-middag-portals])`).forEach((el) => {
    const s = valid(el.getAttribute(ATTR));
    if (s) scopes.add(s);
  });
  const [first] = scopes;
  if (scopes.size > 1 && !warned && import.meta.env?.DEV) {
    warned = true;
    console.warn(
      `[middag] ${scopes.size} plugin scopes on this page and no mount element registered: using "${first}". Mount with mountContract or call registerMountElement(el).`,
    );
  }
  return first;
}

/** Selector of the roots (app roots and portal containers) of a scope. */
export function rootsSelector(scope: string | undefined): string {
  const s = valid(scope);
  return s ? `.middag-root[${ATTR}="${s}"]` : ".middag-root";
}

/** Reset the registered scope (tests). */
export function resetMountScope(): void {
  registered = undefined;
  warned = false;
}
