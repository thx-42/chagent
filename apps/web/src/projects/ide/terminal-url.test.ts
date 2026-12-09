import { expect, test } from "vitest";
import { terminalUrl } from "./terminal-url.ts";

test("builds a secure WebSocket address with the terminal's size", () => {
  expect(
    terminalUrl(
      "w1",
      "p/1",
      { cols: 120, rows: 30 },
      { protocol: "https:", host: "felis.example" },
    ),
  ).toBe(
    "wss://felis.example/api/workspaces/w1/projects/p%2F1/terminal?cols=120&rows=30",
  );
});

test("uses an unsecured WebSocket on http", () => {
  expect(
    terminalUrl(
      "w1",
      "p1",
      { cols: 80, rows: 24 },
      { protocol: "http:", host: "localhost:5173" },
    ),
  ).toMatch(/^ws:\/\/localhost:5173\//);
});
