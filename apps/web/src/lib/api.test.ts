import { z } from "@chagent/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./api.ts";

const schema = z.object({ context: z.string() });

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api", () => {
  it("sends the body as JSON and returns the parsed payload", async () => {
    const fetchMock = vi.fn(async (_path: string, _init?: RequestInit) =>
      json({ context: "abc" }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await api("/api/setup", schema, {
      body: { token: "t", handle: "teo" },
    });

    expect(result).toEqual({ context: "abc" });
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe("/api/setup");
    expect(init).toMatchObject({
      method: "POST",
      body: JSON.stringify({ token: "t", handle: "teo" }),
      headers: { "content-type": "application/json" },
    });
  });

  it("throws an ApiError carrying the server code and French message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json(
          {
            code: "INVALID_TOKEN",
            message: "Ce lien est déjà utilisé.",
          },
          403,
        ),
      ),
    );

    const failure = api("/api/setup", schema, { body: {} });
    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({
      code: "INVALID_TOKEN",
      message: "Ce lien est déjà utilisé.",
      status: 403,
    });
  });

  it("falls back to a readable error when the body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 500 })),
    );

    await expect(api("/api/setup", schema)).rejects.toMatchObject({
      code: "INTERNAL",
      status: 500,
    });
  });
});
