import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Vitest covers unit tests for the game engine, rules, deck logic and
 * server utilities. End-to-end browser flows live under `e2e/` and are
 * run by Playwright instead.
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    exclude: ["node_modules", ".next", "e2e", "src/generated"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["src/game/**", "src/lib/**", "src/server/**", "src/utils/**"],
      exclude: ["src/generated/**", "**/*.test.ts"],
    },
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` throws outside React Server Components; tests run in Node.
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
});
