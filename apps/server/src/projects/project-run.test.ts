import { expect, test } from "vitest";
import { detectRunCommand } from "./project-run.ts";

const scripts = (value: Record<string, string>) =>
  JSON.stringify({ name: "kumo-web", scripts: value });

test("runs the dev script with the package manager of the lock file", () => {
  const both = scripts({ dev: "vite", start: "node server.js" });
  expect(detectRunCommand(both, ["package.json"])).toBe("npm run dev");
  expect(detectRunCommand(both, ["pnpm-lock.yaml"])).toBe("pnpm dev");
  expect(detectRunCommand(both, ["yarn.lock"])).toBe("yarn dev");
  expect(detectRunCommand(both, ["bun.lockb"])).toBe("bun run dev");
  expect(detectRunCommand(both, ["bun.lock"])).toBe("bun run dev");
});

test("falls back to the start script", () => {
  const start = scripts({ start: "node server.js", build: "tsc" });
  expect(detectRunCommand(start, [])).toBe("npm run start");
  expect(detectRunCommand(start, ["pnpm-lock.yaml"])).toBe("pnpm start");
});

test("detects nothing without a usable package.json", () => {
  expect(detectRunCommand(null, ["pnpm-lock.yaml"])).toBeNull();
  expect(detectRunCommand("{ not json", [])).toBeNull();
  expect(detectRunCommand(JSON.stringify({ scripts: "dev" }), [])).toBeNull();
  expect(detectRunCommand(scripts({ build: "tsc" }), [])).toBeNull();
});
