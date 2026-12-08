import { createHash } from "node:crypto";
import type Docker from "dockerode";
import type { NetworkCreateOptions } from "dockerode";
import { failed, statusCodeOf } from "./docker-runtime.ts";
import {
  assertProjectId,
  projectContainerName,
  projectLabels,
  projectNetwork,
} from "./project-names.ts";

export const BRIDGE_NAME_OPTION = "com.docker.network.bridge.name";

/**
 * The bridge's interface on the host: `chp…` when the local network is cut,
 * `chl…` when open, so one rule on `chp+` covers every cut project (D-156).
 * Linux allows 15 characters.
 */
export function projectBridgeName(id: string, localNetwork: boolean): string {
  assertProjectId(id);
  const hash = createHash("sha256").update(id).digest("hex").slice(0, 12);
  return `${localNetwork ? "chl" : "chp"}${hash}`;
}

export function projectNetworkConfig(
  id: string,
  localNetwork: boolean,
): NetworkCreateOptions {
  return {
    Name: projectNetwork(id),
    Driver: "bridge",
    Labels: projectLabels(id),
    CheckDuplicate: true,
    Options: { [BRIDGE_NAME_OPTION]: projectBridgeName(id, localNetwork) },
  };
}

/** The bridge name of the existing network; null when there is none. */
async function currentBridge(
  docker: Docker,
  name: string,
): Promise<string | null> {
  try {
    const info = await docker.getNetwork(name).inspect();
    return info.Options?.[BRIDGE_NAME_OPTION] ?? "";
  } catch (error) {
    if (statusCodeOf(error) === 404) return null;
    throw failed("inspecting the project network", error);
  }
}

export async function removeNetwork(
  docker: Docker,
  name: string,
): Promise<void> {
  try {
    await docker.getNetwork(name).remove();
  } catch (error) {
    if (statusCodeOf(error) !== 404) {
      throw failed("removing the project network", error);
    }
  }
}

async function removeContainer(docker: Docker, id: string): Promise<void> {
  try {
    await docker.getContainer(projectContainerName(id)).remove({ force: true });
  } catch (error) {
    if (statusCodeOf(error) !== 404) {
      throw failed("removing the project container", error);
    }
  }
}

/**
 * Creates the project's network with the bridge its local network asks for.
 * A network with another bridge (the switch changed, or made before D-156) is
 * recreated, and the container with it; the volumes stay.
 */
export async function ensureProjectNetwork(
  docker: Docker,
  id: string,
  localNetwork: boolean,
): Promise<void> {
  const config = projectNetworkConfig(id, localNetwork);
  const current = await currentBridge(docker, config.Name);
  if (current === config.Options?.[BRIDGE_NAME_OPTION]) return;
  if (current !== null) {
    await removeContainer(docker, id);
    await removeNetwork(docker, config.Name);
  }
  try {
    await docker.createNetwork(config);
  } catch (error) {
    if (statusCodeOf(error) !== 409) {
      throw failed("creating the project network", error);
    }
  }
}
