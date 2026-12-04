import { defineConfig } from "vitest/config";

/** Calls a real model and spends real credits: opt-in, never part of CI. */
export default defineConfig({
  test: {
    include: ["apps/server/src/e2e/live/**/*.live.ts"],
    exclude: ["**/node_modules/**", "**/.worktrees/**"],
    maxWorkers: 1,
    testTimeout: 120_000,
    hookTimeout: 60_000,
    reporters: ["verbose"],
  },
});
