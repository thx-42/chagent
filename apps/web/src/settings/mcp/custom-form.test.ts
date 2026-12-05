import { expect, test } from "vitest";
import {
  buildMcpConfig,
  deriveMcpName,
  draftToForm,
  emptyCustomForm,
  parseEnv,
  splitArgs,
} from "./custom-form.ts";

test("derives a valid technical name from a free title", () => {
  expect(deriveMcpName("Notes de voyage")).toBe("notes-de-voyage");
  expect(deriveMcpName("123 Météo")).toBe("meteo");
  expect(deriveMcpName("Déjà vu !")).toBe("deja-vu");
});

test("splits arguments on spaces and keeps quoted groups", () => {
  expect(splitArgs("--mode \"a b\" 'c d' --flag")).toEqual([
    "--mode",
    "a b",
    "c d",
    "--flag",
  ]);
});

test("reads KEY=value lines and ignores comments", () => {
  expect(parseEnv("A=1\n# note\n\nB=x=y")).toEqual({ A: "1", B: "x=y" });
});

test("builds remote config, with empty OAuth when no client is given", () => {
  const config = buildMcpConfig(
    { ...emptyCustomForm, url: "https://example.test/mcp", auth: "oauth" },
    { X_API_KEY: "{{vault:notes}}" },
  );
  expect(config).toEqual({
    kind: "remote",
    url: "https://example.test/mcp",
    headers: { X_API_KEY: "{{vault:notes}}" },
    oauth: {},
  });
});

test("builds local config and merges the draft fields", () => {
  const config = buildMcpConfig(
    {
      ...emptyCustomForm,
      kind: "local",
      command: " npx ",
      args: "@playwright/mcp",
      env: "A=1",
    },
    { B: "2", EMPTY: "" },
  );
  expect(config).toEqual({
    kind: "local",
    command: "npx",
    args: ["@playwright/mcp"],
    env: { A: "1", B: "2" },
  });
});

test("prefills the form from a draft", () => {
  const form = draftToForm({
    name: "notes",
    title: "Notes",
    config: {
      kind: "remote",
      url: "https://example.test/mcp",
      headers: {},
      oauth: { clientId: "abc" },
    },
    fields: [],
  });
  expect(form.title).toBe("Notes");
  expect(form.url).toBe("https://example.test/mcp");
  expect(form.auth).toBe("oauth");
  expect(form.clientId).toBe("abc");
});

test("keeps a draft's arguments whole and asks each variable once", () => {
  const form = draftToForm({
    name: "notes",
    title: "Notes",
    config: {
      kind: "local",
      command: "npx",
      args: ["-y", "a b", 'say "hi"'],
      env: { TOKEN: "", MODE: "fast" },
    },
    fields: [{ key: "TOKEN", required: false, secret: true, description: "" }],
  });
  expect(splitArgs(form.args)).toEqual(["-y", "a b", 'say "hi"']);
  expect(form.env).toBe("MODE=fast");
  expect(buildMcpConfig(form, { TOKEN: "" })).toMatchObject({
    env: { MODE: "fast" },
  });
});
