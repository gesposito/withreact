import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The site's unit tests run in jsdom so components, the registry and the
// testing fake all see a DOM. `@/` resolves the way tsconfig's paths do.
export default defineConfig({
  resolve: {
    alias: [{ find: /^@\//, replacement: `${fileURLToPath(new URL("./src/", import.meta.url))}` }],
  },
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
  },
});
