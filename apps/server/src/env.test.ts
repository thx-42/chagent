import { expect, test } from "vitest";
import { parseEnv } from "./env.ts";
import { AppError } from "./errors.ts";

test("uses the loopback address by default", () => {
  expect(parseEnv({})).toMatchObject({
    listen: { host: "127.0.0.1", port: 8787 },
    origin: "http://localhost:8787",
    vaultKey: undefined,
  });
});

test("parses a configured listen address", () => {
  expect(parseEnv({ CHAGENT_LISTEN: "0.0.0.0:9000" })).toMatchObject({
    listen: { host: "0.0.0.0", port: 9000 },
  });
});

test.each(["localhost:no", "localhost:0", "localhost:65536", "localhost"])(
  "rejects an invalid listen address (%s)",
  (address) => {
    const parse = () => parseEnv({ CHAGENT_LISTEN: address });
    expect(parse).toThrow(AppError);
    expect(parse).toThrow(/CHAGENT_LISTEN/);
  },
);

test("keeps only the origin of the public URL", () => {
  const env = parseEnv({ CHAGENT_ORIGIN: "https://chagent.exemple.fr/" });
  expect(env.origin).toBe("https://chagent.exemple.fr");
});

test.each(["chagent.exemple.fr", "ftp://exemple.fr", "https://exemple.fr/app"])(
  "rejects an invalid public URL (%s)",
  (origin) => {
    expect(() => parseEnv({ CHAGENT_ORIGIN: origin })).toThrow(
      /CHAGENT_ORIGIN/,
    );
  },
);

test("decodes the vault key without ever quoting it", () => {
  const key = Buffer.alloc(32, 7).toString("base64");
  expect(parseEnv({ CHAGENT_VAULT_KEY: key }).vaultKey).toHaveLength(32);
  const parse = () => parseEnv({ CHAGENT_VAULT_KEY: "c2hvcnQ=" });
  expect(parse).toThrow(/CHAGENT_VAULT_KEY/);
  expect(parse).not.toThrow(/c2hvcnQ/);
});

test("reads how far to trust the proxy", () => {
  expect(parseEnv({}).trustProxy).toEqual({ kind: "none" });
  expect(
    parseEnv({ CHAGENT_TRUST_PROXY: "x-forwarded-for:2" }).trustProxy,
  ).toEqual({ kind: "x-forwarded-for", hops: 2 });
  expect(() => parseEnv({ CHAGENT_TRUST_PROXY: "all" })).toThrow(
    /CHAGENT_TRUST_PROXY/,
  );
});
