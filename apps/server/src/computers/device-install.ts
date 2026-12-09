import { readFile } from "node:fs/promises";
import { Hono } from "hono";
import { nodeRelease } from "../machines/ssh-install.ts";

const template = await readFile(
  new URL("./device-install.sh", import.meta.url),
  "utf8",
);

/** Official SHA-256 of Node's macOS archives, next to the Linux ones (D-174). */
const darwin = {
  arm64: "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d",
  x64: "c53383238206b9ae4db23c5d8a63645e2e753bec8ab51a49cc81939aa64e9422",
};
const ptyVersion = "1.2.0-beta.18";

/** The install script, with this server's address and the pinned versions filled in. */
export function deviceInstallScript(origin: string): string {
  const values: Record<string, string> = {
    SERVER: origin,
    NODE_VERSION: nodeRelease.version,
    PTY_VERSION: ptyVersion,
    SHA_DARWIN_ARM64: darwin.arm64,
    SHA_DARWIN_X64: darwin.x64,
    SHA_LINUX_X64: nodeRelease.x86_64.sha256,
    SHA_LINUX_ARM64: nodeRelease.aarch64.sha256,
  };
  return template.replaceAll(/__([A-Z0-9_]+)__/g, (whole, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`Unknown placeholder ${whole}`);
    return value;
  });
}

/**
 * The script and the bundle a computer downloads to join chagent. Neither holds
 * a secret: the pairing code is typed by the person, never served (D-174).
 */
export function deviceInstallRoutes(input: {
  origin: string;
  bundlePath: string;
}) {
  return new Hono()
    .get("/spawner/install.sh", (context) =>
      context.text(deviceInstallScript(input.origin), 200, {
        "content-type": "text/x-shellscript; charset=utf-8",
      }),
    )
    .get("/spawner/chagent-node.mjs", async (context) => {
      try {
        const bundle = await readFile(input.bundlePath);
        return context.body(new Uint8Array(bundle), 200, {
          "content-type": "text/javascript; charset=utf-8",
        });
      } catch (error) {
        if ((error as { code?: string }).code !== "ENOENT") throw error;
        return context.json(
          {
            code: "NODE_BUNDLE_MISSING",
            message:
              "Le paquet chagent-node n’est pas construit sur ce serveur : lancez pnpm --filter @chagent/spawner bundle.",
          },
          404,
        );
      }
    });
}
