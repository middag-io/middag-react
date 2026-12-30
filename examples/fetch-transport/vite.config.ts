import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { pages } from "./server";

const REPO = path.resolve(import.meta.dirname, "../..");

/** `npm run example:fetch`. The library is read from its sources, as the demo does. */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss(), pages()],
  // There is no index.html to read the packages from.
  optimizeDeps: { entries: ["main.tsx"] },
  resolve: {
    alias: [
      { find: /^@middag-io\/react$/, replacement: path.join(REPO, "src/index.ts") },
      {
        find: /^@middag-io\/react\/theme\/(.*)$/,
        replacement: path.join(REPO, "src/base/theme/$1"),
      },
      { find: /^@\/(.*)$/, replacement: path.join(REPO, "src/$1") },
    ],
  },
  server: { fs: { allow: [REPO] } },
});
