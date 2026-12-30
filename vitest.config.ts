import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Array form: ordered, first match wins. The @middag-io/react subpaths
    // must be listed before the bare specifier so they are not swallowed by it.
    alias: [
      {
        find: /^@middag-io\/react\/reui\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/primitives/reui/$1"),
      },
      {
        find: /^@middag-io\/react\/form\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/base/form/$1"),
      },
      {
        find: /^@middag-io\/react\/partials\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/base/partials/$1"),
      },
      {
        find: /^@middag-io\/react\/i18n\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/i18n/$1"),
      },
      {
        find: /^@middag-io\/react\/lib\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/lib/$1"),
      },
      {
        find: /^@middag-io\/react\/shell\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/base/shell/$1"),
      },
      {
        find: /^@middag-io\/react\/utils\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/base/utils/$1"),
      },
      {
        find: /^@middag-io\/react\/theme\/(.*)$/,
        replacement: path.resolve(__dirname, "./src/base/theme/$1"),
      },
      {
        find: /^@middag-io\/react\/schemas\/(.*)$/,
        replacement: path.resolve(__dirname, "./docs/public/schemas/$1"),
      },
      {
        find: /^@middag-io\/react-inertia\/(.*)$/,
        replacement: path.resolve(__dirname, "./packages/react-inertia/src/$1"),
      },
      { find: /^@middag-io\/react$/, replacement: path.resolve(__dirname, "./src/index.ts") },
      { find: /^@\/(.*)$/, replacement: path.resolve(__dirname, "./src/$1") },
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    // Pin the timezone so local-calendar logic (time.ts relative/group labels)
    // is deterministic across developer machines and CI.
    env: { TZ: "UTC" },
    // 5s (the vitest default) is not a statement about these tests: they take
    // milliseconds. It is a statement about the machine. Since the suite began
    // driving three browser engines alongside 129 jsdom files, three tests
    // started timing out on module load alone — green in isolation, green with
    // `--project utc`, red in the full run. Raised so a loaded machine or a
    // slower CI runner reports real failures instead of starvation.
    testTimeout: 15_000,
    // The whole suite runs in UTC. The tests under tests/tz/ run again in two
    // zones west of Greenwich, one without DST (Sao Paulo) and one with it
    // (New York), where a date read as UTC falls on the previous day.
    projects: [
      // `include` lives in each project: with `extends: true` a project's
      // include is added to the root one, not put in its place.
      {
        extends: true,
        test: {
          name: "utc",
          include: ["tests/**/*.test.{ts,tsx}"],
          exclude: ["tests/css/host-isolation.test.ts", "tests/browser/**"],
        },
      },
      // The host-isolation and transport suites drive three real browser engines.
      // Run them in a project of its own, one file at a time: sharing the worker pool with
      // the jsdom files starved them of CPU and tests with a 5s timeout began
      // to fail on load alone, with nothing wrong in them.
      {
        extends: true,
        test: {
          name: "browsers",
          include: ["tests/css/host-isolation.test.ts", "tests/browser/**/*.test.ts"],
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
      ...["America/Sao_Paulo", "America/New_York"].map((tz) => ({
        extends: true,
        test: {
          name: `tz:${tz}`,
          include: ["tests/tz/**/*.test.{ts,tsx}"],
          env: { TZ: tz },
        },
      })),
    ],
    coverage: {
      provider: "v8",
      // Measure the published library surface only. Read-only synced trees
      // (reui/examples), generated contracts, type-only decls and barrels
      // carry no testable logic and would only skew the ratio.
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/primitives/reui/**",
        "src/primitives/examples/**",
        "src/primitives/ui/**",
        "src/contracts/generated/**",
        "src/**/*.d.ts",
        "src/**/index.ts",
        "src/assets/**",
      ],
      reporter: ["text-summary", "text", "html"],
      // Regression floor ≈ baseline − 2pp (baseline 2026-07-04, 396 tests:
      // stmts 56.12 · branch 44.13 · funcs 52.59 · lines 57.50). Not a target —
      // raise as coverage grows; never lower without a reason stated in the PR.
      thresholds: {
        statements: 54,
        branches: 42,
        functions: 50,
        lines: 55,
      },
    },
  },
});
