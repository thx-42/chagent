import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

/** What `chagent-node pair` leaves for the next runs (D-174). */
const deviceConfigSchema = z.object({
  /** The server's spawner socket, such as `wss://chagent.example/spawner`. */
  url: z.url({ protocol: /^wss?$/ }),
  token: z.string().min(1),
});

export type DeviceConfig = z.infer<typeof deviceConfigSchema>;

export function deviceDir(home = homedir()): string {
  return join(home, ".chagent-node");
}

function configPath(home: string): string {
  return join(deviceDir(home), "device.json");
}

/** Writes the token readable by this user only. */
export async function saveDeviceConfig(
  config: DeviceConfig,
  home = homedir(),
): Promise<void> {
  await mkdir(deviceDir(home), { recursive: true, mode: 0o700 });
  const path = configPath(home);
  await writeFile(path, `${JSON.stringify(config)}\n`, { mode: 0o600 });
  // `mode` does not apply to a file that already existed.
  await chmod(path, 0o600);
}

/** The saved pairing, or undefined when this computer was never paired. */
export async function loadDeviceConfig(
  home = homedir(),
): Promise<DeviceConfig | undefined> {
  let raw: string;
  try {
    raw = await readFile(configPath(home), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
  return deviceConfigSchema.parse(JSON.parse(raw));
}
