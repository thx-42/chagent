import { Hono } from "hono";
import { expect, test } from "vitest";
import { securityHeaders } from "./security-headers.ts";

async function policyOf(frameSources?: string[]): Promise<string> {
  const app = new Hono()
    .use(securityHeaders(frameSources))
    .get("/", (c) => c.text("ok"));
  const response = await app.request("/");
  return response.headers.get("content-security-policy") ?? "";
}

test("chagent's own pages frame nothing but themselves, and the previews they are told of", async () => {
  expect(await policyOf()).toContain("frame-src 'self'");
  expect(await policyOf()).not.toContain("localhost");
  const policy = await policyOf(["http://*.localhost:8787"]);
  expect(policy).toContain("frame-src 'self' http://*.localhost:8787");
  // Nobody may frame chagent itself, whatever the previews are.
  expect(policy).toContain("frame-ancestors 'none'");
});
