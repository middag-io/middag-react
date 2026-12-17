/**
 * Vite plugin — lift Tailwind's `utilities` and `base` layers out of `@layer`
 * and scope them to the app root (`.middag-root`).
 *
 * This lived in the Moodle plugin and was rediscovered there, one production
 * failure at a time. It belongs here, for the same reason the portal boundary
 * does (middag-react#161): a library that needs a defence to render correctly
 * ships that defence, instead of leaving every host to find out the hard way.
 * `.middag-root` is already a required class on the app root
 * (demo/index.html), so the scope costs a host nothing.
 *
 * MEASURED, three engines, host stylesheet loaded first:
 *
 *   baseline     inside .middag-root: Boost wins   outside: untouched
 *   important    inside .middag-root: library wins outside: LIBRARY LEAKS OUT
 *   this plugin  inside .middag-root: library wins outside: untouched
 *
 * The middle row is why `@import "tailwindcss" important` alone is not the
 * answer, and why `important(".middag-root")` is not either — Tailwind v4
 * accepts that argument and silently emits no `!important` at all. The scope
 * is half the mechanism, not a detail.
 *
 * WHY
 * ---
 * CSS cascade layers lose to unlayered CSS, whatever the specificity. Tailwind
 * v4 emits everything inside `@layer theme|base|utilities`; Moodle's Boost
 * theme ships ~1 MB of UNLAYERED CSS. So every Boost rule outranks every
 * utility we emit — `.bg-primary` on a button loses to Boost's button styling,
 * and the component renders with Moodle's blue instead of the design token.
 * Measured on /local/middag/index.php/customform before this plugin:
 *
 *     [data-slot=button]  background-color: rgb(15,108,191)   (Boost blue)
 *                         color:            rgb(15,108,191)   (label invisible)
 *
 * The `all: initial` barrier in ui/src/theme.css (ADR-807) only blocks
 * INHERITED properties. Direct matches on descendants need this.
 *
 * WHAT
 * ----
 * `utilities` and `base` (preflight) are both unwrapped; `theme` (custom
 * properties) stays layered — tokens are inherited values, which the
 * `all: initial` barrier already protects.
 *
 * Preflight was left layered at first, on the grounds that unlayering it would
 * push a global reset onto every Moodle page. That is true of an UNSCOPED
 * unwrap. Scoped, `*` becomes `.middag-root *` and the reset cannot touch one
 * element outside the React root, while finally beating Boost's unlayered
 * `button`/`a`/`h1`-`h6`/`ul` — the direct-match leak `all: initial` cannot
 * close, since that barrier only stops INHERITED properties.
 *
 * Utility selectors are flat class selectors, so prefixing with a descendant
 * combinator is safe and raises specificity by one class (0,1,0), which is
 * enough to beat Boost's typical `.btn`-style rules while still losing to
 * anything deliberately more specific.
 *
 * Each utility is emitted twice — `.middag-root .x` and `.middag-root.x` — so
 * it matches descendants of the root AND the root element itself. See
 * scopeSelector() for why the self form is load-bearing.
 *
 * PER PLUGIN SCOPE (middag-react#252, decided in #212)
 * ----------------------------------------------------
 * Two plugins on one host page each ship their own copy of this CSS, maybe
 * from different versions. With one shared `.middag-root` scope the copy
 * loaded last won for both, a theme override of one leaked into the other and
 * the tokens on `:root` were shared. So every rule is scoped to the plugin:
 *
 *   S = .middag-root[data-middag-scope="<scope>"]      specificity (0,2,0)
 *
 * `scope` is required (the plugin's component name); the mount element and
 * every portal container carry `data-middag-scope`. The stable class stays,
 * so host rules on `.middag-root` keep matching. This pass rewrites the WHOLE
 * bundle, not only the two layers it unwraps: the library's own rules on
 * `.middag-root` (component-decisions, theme bridge), the tokens declared on
 * `:root` and on the theme classes, and Tailwind's `@layer theme`. The
 * appearance switch stays global on purpose (`html.dark`, `[data-theme]`):
 * each scoped token block reads it from an ancestor.
 *
 * Rules about the host PAGE stay global: a selector that starts at the
 * document with a qualifier or a combinator (`body.middag-active #app`,
 * `html.x …`, `body > …`). Any other rule is kept as written when the
 * comment `/*! middag-isolate: global *\/` precedes it (the `!` form
 * survives minification).
 *
 * Resulting order: tokens and the theme bridge at (0,2,0); a dark block at
 * (0,3,0); the reset `S *` at (0,2,0); utilities at (0,3,0)-important; the
 * component decisions at (0,4,0)+. Theme classes are matched through
 * `:where()` (no specificity), so a theme on the root and a theme on a
 * descendant rank the same, and a host override such as
 * `html .middag-root[data-middag-scope="x"] { --primary: … }` (0,2,1) wins
 * over every light token block, and `html.dark …` (0,3,1) over the dark ones.
 */
import postcss, { type AtRule, type ChildNode, type Rule } from "postcss";
import type { Plugin } from "vite";

/** The stable class every library root and portal container carries. */
const ROOT_CLASS = ".middag-root";

/** A scope name: the plugin's component name (`local_middag`, `mod_x`…). */
const SCOPE_NAME = /^[a-z0-9][a-z0-9_-]*$/;

export interface CssIsolateOptions {
  /**
   * The plugin scope, usually its component name (`local_middag`). Every rule
   * is scoped to `.middag-root[data-middag-scope="<scope>"]`, which the mount
   * element and the portal containers carry. Required: two plugins on one page
   * must not share a scope.
   */
  scope: string;
}

/** The scoped root selector for a scope name. */
export function scopedRoot(scope: string): string {
  return `${ROOT_CLASS}[data-middag-scope="${scope}"]`;
}

function assertScope(scope: unknown): asserts scope is string {
  if (typeof scope !== "string" || !SCOPE_NAME.test(scope)) {
    throw new Error(
      '[middag-css-isolate] the `scope` option is required: cssIsolate({ scope: "<component>" }), ' +
        "the plugin's component name in lowercase letters, digits, `_` or `-` (for example " +
        'cssIsolate({ scope: "local_middag" })). The mount element must carry the same ' +
        "value in data-middag-scope.",
    );
  }
}

/**
 * Scope one selector to the React root, matching both descendants of the root
 * AND the root element itself.
 *
 * The self form is not cosmetic. Radix portals (Sheet, Dropdown, Tooltip)
 * render outside the app tree, and entry-moodle.tsx tags each portal node with
 * `middag-root` so the app's styles reach it. With only the descendant form,
 * that tag made the node stop matching its OWN utilities: the drawer lost
 * `fixed z-50`, `all: initial` from the .middag-root base rule left it
 * `position: static`, and a static element ignores z-index — so it kept
 * rendering under Moodle's navbar no matter how high the z-index went.
 */
function scopeSelector(selector: string, SCOPE: string): string[] {
  const sel = selector.trim();

  if (sel === "" || sel.includes("[data-middag-scope")) {
    return [sel];
  }
  if (sel.includes(ROOT_CLASS)) {
    return [replaceRoot(sel, SCOPE)];
  }

  // Root-ish selectors hold design tokens — land them ON the React root
  // instead of nesting them under it.
  if (sel === ":root" || sel === "html" || sel === "body" || sel === ":host") {
    return [SCOPE];
  }

  // The universal selector needs the self form spelled out, because
  // `.middag-root*` is not valid CSS — the generic branch below would emit it.
  //
  // This is load-bearing for portals, not a completeness itch. A Radix Sheet
  // renders to <body> and entry-moodle.tsx tags the sheet element ITSELF with
  // `middag-root`; that element carries `border-l` (or -r/-t/-b), and the
  // Tailwind `border-l` utility sets only `border-left-width`. The style comes
  // from preflight's `border: 0 solid` — which, with the descendant form alone,
  // reaches every node INSIDE the drawer and never the drawer itself. So the
  // drawer's own edge fell back to whatever `border-style` happened to be on
  // it, which is not the reset the same component gets in the standalone app.
  //
  // `box-sizing`, `margin` and `padding` ride along for the same reason.
  if (sel === "*") {
    return [`${SCOPE} *`, SCOPE];
  }

  // `.middag-root .x` (descendant) + `.middag-root.x` (the root itself).
  // The self form is only meaningful when the selector starts with a simple
  // compound — a descendant/child combinator up front means it can never be
  // the root element.
  //
  // A leading TYPE selector (`button`, `h1`…) gets no self form: the root is
  // never one of those, and `.middag-root[data-middag-scope="x"]button` is an
  // invalid selector that would drop the whole rule (the old `.middag-rootbutton`
  // was a harmless never-matching class).
  const canBeRoot = /^[.[:#]/.test(sel);

  return canBeRoot ? [`${SCOPE} ${sel}`, `${SCOPE}${sel}`] : [`${SCOPE} ${sel}`];
}

/** Every bare `.middag-root` in a selector becomes the scoped root. */
function replaceRoot(sel: string, scope: string): string {
  return sel.replace(/\.middag-root(?![\w-])(?!\[data-middag-scope)/g, scope);
}

const ROOTISH = new Set([":root", "html", "body", ":host"]);
const MODE = /^(\.dark|\[data-theme="?dark"?\])(?:\s+(.+))?$/;
/**
 * A selector that starts at the host document with a qualifier or a
 * combinator (`html.x …`, `html[…] …`, `body.x …`, `body#x …`,
 * `body > …`, `:root.x …`) is a rule about the host PAGE — the plugin's own
 * layout CSS (full-bleed app, hiding the host header) — and stays global.
 * The exact `:root`, `html`, `body`, `:host` are token blocks and go to the
 * scoped root instead.
 */
const DOCUMENT_RULE = /^(?:html|body|:root)(?:[.#[:]|\s*[>+~]|\s)/;
/** The opt-out comment, as in the design-token lint: `/*! middag-isolate: global *\/`. */
const GLOBAL_COMMENT = /^!?\s*middag-isolate:\s*global\b/;
const THEME = /^(\.theme-[\w-]+|\[class\*="?theme-"?\])(.*)$/;

/**
 * Scope a rule that lives OUTSIDE the unwrapped layers: the library's own
 * unlayered rules, the token blocks and Tailwind's `@layer theme`.
 *
 * - a selector on `.middag-root` gets the scoped root in its place;
 * - `:root`, `html`, `body`, `:host` (token blocks) become the scoped root;
 * - a theme class (`.theme-x`, `[class*="theme-"]`) may sit on the root, on a
 *   descendant or above the root (`<body>`): every form, the class inside
 *   `:where()`;
 * - a dark ancestor (`.dark`, `[data-theme="dark"]`) stays global, above the
 *   scoped root; `[data-theme="dark"]` also matches the root itself, which is
 *   where applyTheme stamps it;
 * - anything else is scoped as a descendant of the root.
 */
function scopeOuterSelector(selector: string, scope: string): string[] {
  const sel = selector.trim();
  if (sel === "" || sel.includes("[data-middag-scope")) return [sel];

  if (sel.includes(ROOT_CLASS)) {
    const scoped = replaceRoot(sel, scope);
    // `[data-theme="dark"] .middag-root…`: also the root that carries it.
    const m = /^\[data-theme="?dark"?\]\s+(.*)$/.exec(scoped);
    return m && m[1].startsWith(scope)
      ? [scoped, `${scope}[data-theme="dark"]${m[1].slice(scope.length)}`]
      : [scoped];
  }

  if (ROOTISH.has(sel)) return [scope];

  if (DOCUMENT_RULE.test(sel)) return [sel];

  const mode = MODE.exec(sel);
  if (mode) {
    const ancestor = mode[1];
    const selfAttr = /data-theme/.test(ancestor) ? '[data-theme="dark"]' : "";
    const rest = mode[2];
    if (!rest) {
      return selfAttr ? [`${ancestor} ${scope}`, `${scope}${selfAttr}`] : [`${ancestor} ${scope}`];
    }
    const inner = themed(rest, scope);
    const out = inner.map((x) => `${ancestor} ${x}`);
    if (selfAttr) out.push(...themed(rest, `${scope}${selfAttr}`));
    return out;
  }

  if (sel === "*") return [`${scope} *`, scope];
  if (/^\*::/.test(sel)) return [`${scope} ${sel}`, `${scope}${sel.slice(1)}`];

  return themed(sel, scope);
}

/**
 * `rest` under the scoped root. A leading theme class may sit on the root
 * itself, on a descendant, or above the root (the documented `<body>`
 * placement): all three forms, the class inside `:where()`.
 */
function themed(rest: string, scope: string): string[] {
  const t = THEME.exec(rest);
  if (!t) return [`${scope} ${rest}`];
  const cls = `:where(${t[1]})`;
  const tail = t[2];
  // Above the root: the rest of the selector applies inside the root.
  const above =
    tail.trim() === "" ? `${cls} ${scope}` : /^\s/.test(tail) ? `${cls} ${scope}${tail}` : null;
  return [`${scope}${cls}${tail}`, `${scope} ${cls}${tail}`, ...(above ? [above] : [])];
}

function ancestorsOf(rule: Rule): AtRule[] {
  const out: AtRule[] = [];
  let p: postcss.Node | undefined = rule.parent as postcss.Node | undefined;
  while (p) {
    if (p.type === "atrule") out.push(p as AtRule);
    p = p.parent as postcss.Node | undefined;
  }
  return out;
}

/** A rule preceded by the opt-out comment stays as written. */
function optedOut(rule: Rule): boolean {
  const prev = rule.prev();
  return prev?.type === "comment" && GLOBAL_COMMENT.test(prev.text.trim());
}

function insideKeyframes(rule: Rule): boolean {
  return ancestorsOf(rule).some((a) => /keyframes$/.test(a.name));
}

function layerOf(rule: Rule): string | undefined {
  return ancestorsOf(rule)
    .find((a) => a.name === "layer")
    ?.params.trim();
}

/**
 * The transform itself, as a pure function, so the test suite can apply it to
 * a CLI-compiled stylesheet and assert against WHAT SHIPS. Compiling
 * src/tailwind.css raw and testing that tests a stylesheet nobody serves.
 */
export function isolateCss(
  css: string,
  options: CssIsolateOptions,
): { css: string; unwrapped: number; scoped: number } {
  assertScope(options?.scope);
  const SCOPE = scopedRoot(options.scope);
  const root = postcss.parse(css);
  let scoped = 0;

  // Everything outside the two unwrapped layers: the library's unlayered rules,
  // the token blocks and Tailwind's @layer theme. @layer properties (Tailwind's
  // registered defaults) and keyframe steps stay as they are.
  root.walkRules((rule) => {
    if (insideKeyframes(rule) || optedOut(rule)) return;
    const layer = layerOf(rule);
    if (layer === "utilities" || layer === "base" || layer === "properties") return;
    const next = [...new Set(rule.selectors.flatMap((s) => scopeOuterSelector(s, SCOPE)))];
    if (next.join(",") !== rule.selectors.join(",")) scoped++;
    rule.selectors = next;
  });
  let unwrapped = 0;
  const baseNodes: ChildNode[] = [];
  const plainNodes: ChildNode[] = [];
  const variantNodes: ChildNode[] = [];

  root.walkAtRules("layer", (atRule) => {
    // `@layer a, b, c;` — a declaration of order, no body. Leave it: the
    // remaining layers still need their relative order.
    if (!atRule.nodes) {
      return;
    }

    const layer = atRule.params.trim();

    if (layer !== "utilities" && layer !== "base") {
      return;
    }

    // `base` is Tailwind's preflight — the element reset (`button`,
    // `a`, `h1`-`h6`, `ul`, `table`, `input`…). It has to leave the layer
    // for the same reason `utilities` did: layered CSS loses to unlayered
    // CSS whatever the specificity, and Boost is unlayered. Left layered,
    // every component that takes its look from the reset instead of an
    // explicit utility renders with Moodle's chrome — a `<button>` with
    // Boost's padding and border, a `<ul>` with bullets and indent, an
    // `<h3>` with Boost's margins. That is the gap the `all: initial`
    // barrier in theme.css cannot close: it stops INHERITED properties,
    // and these are direct matches on descendants.
    //
    // The original reason for leaving it alone was that unlayering
    // preflight "would push a global reset onto every Moodle page". True
    // of an UNSCOPED unwrap — but scopeSelector prefixes `.middag-root`,
    // so `*` becomes `.middag-root *` and the reset cannot reach a single
    // element outside the React root. Same containment the utilities
    // already rely on.
    const isBase = layer === "base";

    // walkRules (not a loop over direct children): responsive and state
    // variants live in nested at-rules — `@media (min-width:768px){
    // .md\:flex{…} }`, `@supports`, `@container`. Treating only the
    // direct children left those unscoped AND unimportant, so `.hidden`
    // (scoped + important) beat `.md\:flex` and the app sidebar
    // disappeared at desktop width. Keyframe steps are rules too, but
    // their "selectors" are percentages — never touch them.
    atRule.walkRules((node) => {
      const parent = node.parent;
      if (parent && parent.type === "atrule" && /keyframes$/.test((parent as AtRule).name)) {
        return;
      }

      if (!optedOut(node))
        node.selectors = node.selectors.flatMap((sel) => scopeSelector(sel, SCOPE));

      // Bootstrap ships its OWN utility API under names Tailwind also
      // uses — `.bg-primary`, `.border`, `.rounded`, `.shadow`,
      // `.text-center`, `.table`, `.fixed`, `.block` … — and declares
      // them `!important`. Scoping alone raises us to [0,2,0], which
      // still loses to a [0,1,0] `!important`. Measured on the
      // customform page: `color` flipped to the design token once the
      // layer was unwrapped, but `background-color` stayed Boost blue
      // because of `.bg-primary{…!important}`.
      //
      // Marking the scoped utilities important is Tailwind's own
      // documented answer for living inside a legacy stylesheet
      // (`@import "tailwindcss" important`). Blast radius is bounded:
      // only the utilities layer, only inside .middag-root.
      //
      // WHY ALL OF THEM, and not only the ones that collide. Measured
      // against a compiled Boost (1 MB, 3810 !important declarations
      // across 1898 class names) vs this library's 5567 utility
      // declarations: only 124 class names collide by name AND
      // property — `.p-4`, `.mb-3`, `.text-center`, `.bg-primary`,
      // `.shadow`, `.hidden`… the Bootstrap utility namespace. 2.2%.
      // Tempting, and wrong: marking those alone breaks Tailwind's own
      // intra-family order, where a longhand is meant to override a
      // shorthand by coming later. `p-4` collides and `px-6` does not,
      // so `class="p-4 px-6"` would lose its horizontal padding; same
      // for `gap-2`/`gap-x-3` and `border-2`/`border-l`. 917 of the
      // names we emit sit in that hazard. Widening the rule from names
      // to property families lands at 66-76% of the declarations, which
      // buys nothing over all of them and adds a hand-kept table of
      // shorthand relationships that will rot.
      //
      // The count is also not the cost it looks like. No one writes or
      // maintains these: they exist only in the built artifact, added
      // by this transform, like a vendor prefix. The source stays
      // clean.
      //
      // CAVEAT: an author `!important` declaration beats a plain inline
      // style — inline only wins when it is itself `!important`. So any
      // element that both carries a utility class AND is positioned via
      // inline style would be overridden. In practice the components
      // that rely on inline geometry (Radix Popper wrappers) carry no
      // utility classes, so nothing is currently affected — but adding
      // one to such an element would break it silently.
      //
      // The reset is deliberately NOT marked important. A reset is the
      // LOWEST-priority thing in the cascade: `!important` here would let
      // `button{border:0 solid}` beat `.middag-root .border-2{…}` and
      // every bordered button in the app would lose its border. Scoping
      // alone is enough — `.middag-root button` [0,1,1] already outranks
      // Boost's `button` [0,0,1] and `.btn` [0,1,0], while losing to any
      // utility at [0,2,0]-important, which is the order we want.
      if (!isBase) {
        node.walkDecls((decl) => {
          decl.important = true;
        });
      }
    });

    // Two Tailwind emissions land in one file (the engine's prebuilt
    // middag-react.css plus this build's own utilities), so the bundle
    // carries TWO `utilities` layers. Unwrapping each in place puts the
    // second block's plain rules AFTER the first block's variants —
    // `.hidden` then wins over `.md\:flex` (equal specificity, both
    // important, later one wins) and the app sidebar vanishes at desktop
    // width. Collect instead, and re-emit once at the end with variants
    // last, which is the order a single Tailwind build produces.
    for (const node of atRule.nodes) {
      if (isBase) {
        baseNodes.push(node);

        continue;
      }
      (node.type === "atrule" ? variantNodes : plainNodes).push(node);
    }

    atRule.remove();
    unwrapped++;
  });

  if (unwrapped === 0) return { css: root.toString(), unwrapped, scoped };

  // Reset FIRST, utilities after. Both are unlayered now, so a tie on
  // specificity is settled by source order — and a reset that came after
  // the utilities would undo them. This is the order a single Tailwind
  // build emits, restored by hand because the two layers are collected
  // separately.
  //
  // AT THE END OF THE FILE, and that is load-bearing. A consumer bundle
  // carries SEVERAL utility emissions: the ones this pass just unwrapped,
  // plus the library's and react-pro's prebuilt stylesheets, which arrive
  // already unwrapped, important and scoped, so this pass never sees them
  // and cannot move them. Re-inserting at the position the `@layer` block
  // held puts this pass's variants BEFORE those blocks' plain utilities:
  // `.hidden` from a later block then beat `.md:flex` from this one and the
  // app sidebar vanished at desktop width (its container is
  // `hidden … md:flex`). Measured in the Moodle plugin's built
  // host-assets/style-*.css.
  //
  // So source order cannot be what keeps the library's own design decisions
  // (src/base/theme/component-decisions.css) above the utilities: those
  // decisions sit mid-file and the utilities land after them. The decisions
  // win on SPECIFICITY instead — they are scoped to `.middag-root` at
  // [0,3,0] and important, which outranks a [0,2,0] important utility
  // wherever either one lands. See that file's header.
  root.append(...baseNodes, ...plainNodes, ...variantNodes);

  return { css: root.toString(), unwrapped, scoped };
}

export function cssIsolate(options: CssIsolateOptions): Plugin {
  // Fail when the config is read, with the option named, not with a page
  // whose styles silently match nothing.
  assertScope((options as Partial<CssIsolateOptions> | undefined)?.scope);
  const { scope } = options;

  return {
    name: "middag-css-isolate",
    enforce: "post",

    generateBundle(_options, bundle) {
      for (const asset of Object.values(bundle)) {
        if (asset.type !== "asset" || !asset.fileName.endsWith(".css")) {
          continue;
        }

        const source = typeof asset.source === "string" ? asset.source : asset.source.toString();
        const { css, unwrapped, scoped } = isolateCss(source, { scope });
        if (unwrapped === 0 && scoped === 0) continue;
        asset.source = css;

        this.warn(
          `[middag-css-isolate] ${asset.fileName}: ${unwrapped} base/utilities layer(s) unwrapped and every rule scoped to ${scopedRoot(scope)}`,
        );
      }
    },
  };
}
