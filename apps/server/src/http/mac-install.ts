import { readFile } from "node:fs/promises";
import { Hono } from "hono";

const script = await readFile(
  new URL("./mac-install.sh", import.meta.url),
  "utf8",
);

/** `curl -fsSL https://<instance>/mac | sh`: installs the Mac app (D-199). Holds no secret. */
export function macInstallRoutes() {
  return new Hono().get("/mac", (context) =>
    context.text(script, 200, {
      "content-type": "text/x-shellscript; charset=utf-8",
    }),
  );
}
