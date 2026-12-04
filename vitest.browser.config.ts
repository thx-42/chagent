import { defineConfig } from "vitest/config";

/** Real-browser journey: heavy, so kept out of `pnpm check`. */
export default defineConfig({
  test: {
    include: ["apps/server/src/e2e/browser/**/*.browser.ts"],
    exclude: ["**/node_modules/**", "**/.worktrees/**"],
    maxWorkers: 1,
    testTimeout: 60_000,
    hookTimeout: 180_000,
    reporters: ["verbose"],
  },
});
