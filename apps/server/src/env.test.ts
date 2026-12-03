import { expect, test } from "vitest";
import { parseEnv } from "./env.ts";
import { AppError } from "./errors.ts";

test("uses the loopback address by default", () => {
  expect(parseEnv({})).toEqual({ listen: { host: "127.0.0.1", port: 8787 } });
});

test("parses a configured listen address", () => {
  expect(parseEnv({ CHAGENT_LISTEN: "0.0.0.0:9000" })).toEqual({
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
