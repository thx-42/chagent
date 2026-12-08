import { readFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

type Asset = { body: Buffer; type: string };

/**
 * The bridge and its one dependency (D-170), read once. The bridge only
 * answers chagent's window: its origin is written into it here.
 */
export function createPreviewAssets(origin: URL) {
  const bridge = readFileSync(new URL("./bridge.js", import.meta.url), "utf8");
  const script = "text/javascript; charset=utf-8";
  const assets = new Map<string, Asset>([
    [
      "/__chagent/bridge.js",
      {
        body: Buffer.from(
          bridge.replace('"__CHAGENT_ORIGIN__"', JSON.stringify(origin.origin)),
        ),
        type: script,
      },
    ],
    [
      "/__chagent/finder.js",
      { body: readFileSync(require.resolve("@medv/finder")), type: script },
    ],
  ]);
  return {
    /** Answers with a bridge file; false for any other path. */
    serve(path: string, response: ServerResponse): boolean {
      const asset = assets.get(path);
      if (asset === undefined) return false;
      response.writeHead(200, {
        "content-type": asset.type,
        "content-length": String(asset.body.length),
        "cache-control": "no-store",
      });
      response.end(asset.body);
      return true;
    },
  };
}
