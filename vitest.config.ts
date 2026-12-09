import { configDefaults, defineConfig } from "vitest/config";

const exclude = [...configDefaults.exclude, "**/.worktrees/**"];

export default defineConfig({
  test: {
    maxWorkers: 2,
    // A shared CI runner is several times slower than a laptop.
    testTimeout: 20_000,
    exclude,
    projects: [
      {
        extends: true,
        test: {
          name: "web",
          include: ["apps/web/**/*.test.{ts,tsx}"],
          setupFiles: ["apps/web/src/i18n/test-setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "node",
          include: ["**/*.test.{ts,tsx}"],
          exclude: [...exclude, "apps/web/**"],
        },
      },
    ],
  },
});
