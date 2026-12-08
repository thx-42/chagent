import { EDITOR_PORT, type ProjectPort } from "@chagent/shared";
import type { SpawnerLink } from "../computers/link.ts";

type Link = Pick<SpawnerLink, "request">;

const READ_TIMEOUT_MS = 10_000;
/** The `st` column of a socket waiting for connections. */
const LISTEN = "0A";

/** Four bytes of /proc/net/tcp, a 32-bit word written in host (little-endian) order. */
function wordBytes(hex: string): number[] {
  const bytes: number[] = [];
  for (let index = 6; index >= 0; index -= 2) {
    bytes.push(Number.parseInt(hex.slice(index, index + 2), 16));
  }
  return bytes;
}

function ipv6Of(bytes: readonly number[]): string {
  const mapped =
    bytes.slice(0, 10).every((byte) => byte === 0) &&
    bytes[10] === 0xff &&
    bytes[11] === 0xff;
  if (mapped) return `::ffff:${bytes.slice(12).join(".")}`;
  const groups: string[] = [];
  for (let index = 0; index < bytes.length; index += 2) {
    groups.push(
      (((bytes[index] ?? 0) << 8) | (bytes[index + 1] ?? 0)).toString(16),
    );
  }
  // The URL parser writes an IPv6 address in its short canonical form.
  return new URL(`http://[${groups.join(":")}]`).hostname.slice(1, -1);
}

/** A hexadecimal address of /proc/net/tcp or tcp6, as people write it. */
function addressOf(hex: string): string | undefined {
  if (!/^[0-9A-Fa-f]+$/.test(hex)) return undefined;
  if (hex.length === 8) return wordBytes(hex).join(".");
  if (hex.length !== 32) return undefined;
  const bytes: number[] = [];
  for (let index = 0; index < 32; index += 8) {
    bytes.push(...wordBytes(hex.slice(index, index + 8)));
  }
  return ipv6Of(bytes);
}

function listeningOf(line: string): ProjectPort | undefined {
  const fields = line.trim().split(/\s+/);
  const local = fields[1];
  if (fields[3] !== LISTEN || local === undefined) return undefined;
  const [hexAddress, hexPort] = local.split(":");
  if (hexAddress === undefined || hexPort === undefined) return undefined;
  const address = addressOf(hexAddress);
  const port = Number.parseInt(hexPort, 16);
  if (address === undefined || !(port >= 1 && port <= 65535)) return undefined;
  return { port, address };
}

/**
 * The listening TCP ports of /proc/net/tcp and /proc/net/tcp6 lines, one per
 * port (the first address wins), sorted by port.
 */
export function parseListeningPorts(text: string): ProjectPort[] {
  const byPort = new Map<number, ProjectPort>();
  for (const line of text.split("\n")) {
    const found = listeningOf(line);
    // Docker's embedded DNS listens on 127.0.0.11 in every container: not the project's.
    if (found?.address === "127.0.0.11") continue;
    // The project's editor is chagent's, not one of the project's servers (D-171).
    if (found?.port === EDITOR_PORT) continue;
    if (found !== undefined && !byPort.has(found.port)) {
      byPort.set(found.port, found);
    }
  }
  return [...byPort.values()].sort((left, right) => left.port - right.port);
}

/** The TCP ports listening in the project's container. */
export async function projectPorts(
  link: Link,
  projectId: string,
): Promise<ProjectPort[]> {
  // tcp6 is missing when IPv6 is off: what could be read still counts.
  const result = await link.request({
    type: "project.exec",
    projectId,
    command: "cat /proc/net/tcp /proc/net/tcp6 2>/dev/null",
    timeoutMs: READ_TIMEOUT_MS,
  });
  return parseListeningPorts(result.stdout);
}
