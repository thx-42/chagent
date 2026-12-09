import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { macInstallRoutes } from "./mac-install.ts";

test("the instance serves the Mac app's install script, valid for sh", async () => {
  const response = await macInstallRoutes().request("/mac");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/x-shellscript");
  const script = await response.text();
  expect(script).toContain("releases/latest/download/chagent-mac-$arch.zip");
  // `sh -n` parses without running anything.
  execFileSync("sh", ["-n"], { input: script });
});
