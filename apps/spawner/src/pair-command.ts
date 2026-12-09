import { arch, hostname, type as osType, release } from "node:os";
import { devicePairedSchema } from "@chagent/shared";
import { type DeviceConfig, saveDeviceConfig } from "./device-config.ts";

export type PairInput = {
  server: string;
  code: string;
  name?: string | undefined;
  home?: string | undefined;
  fetch?: typeof fetch | undefined;
};

/** `https://host[:port]` becomes the spawner socket `wss://host[:port]/spawner`. */
export function spawnerUrlOf(server: string): string {
  const url = new URL(server);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(
      `The server address must start with http:// or https://, not "${server}".`,
    );
  }
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/spawner";
  url.search = "";
  return url.toString();
}

/**
 * Exchanges an administrator's code for this computer's token and keeps it
 * in ~/.chagent-node (D-174). Returns what was saved.
 */
export async function pairDevice(input: PairInput): Promise<DeviceConfig> {
  const url = new URL("/spawner/pair", input.server);
  const response = await (input.fetch ?? fetch)(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      code: input.code,
      name: input.name ?? hostname(),
      os: `${osType()} ${release()}`,
      arch: arch(),
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `The server refused the pairing (${response.status}): ${detail.slice(0, 300)}`,
    );
  }
  const paired = devicePairedSchema.parse(await response.json());
  const config = { url: spawnerUrlOf(input.server), token: paired.token };
  await saveDeviceConfig(config, input.home);
  return config;
}
