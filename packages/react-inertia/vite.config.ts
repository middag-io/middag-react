import path from "node:path";
import { defineConfig } from "vite";

/** One file for each host, and one shared chunk; every package stays outside. */
export default defineConfig({
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    copyPublicDir: false,
    lib: {
      entry: {
        moodle: path.resolve(__dirname, "src/moodle.ts"),
        wordpress: path.resolve(__dirname, "src/wordpress.ts"),
      },
      formats: ["es"],
    },
    rollupOptions: {
      external: [/^@inertiajs\//, /^@middag-io\/react$/, /^react(\/|$)/],
      output: { chunkFileNames: "inertia-[hash].js" },
    },
    minify: false,
  },
});
