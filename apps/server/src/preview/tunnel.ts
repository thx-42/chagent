import { Duplex } from "node:stream";
import type { SpawnerRequest } from "@chagent/shared";
import type { Logger } from "pino";
import type { ScreenRelay } from "../computers/screen-relay.ts";

export type TunnelDeps = {
  /** The machines' spawners: only opening a port is asked of them. */
  links: {
    of(machineId: string): {
      request(
        request: Omit<
          Extract<SpawnerRequest, { type: "project.port.open" }>,
          "id"
        >,
      ): Promise<unknown>;
    };
  };
  relay: ScreenRelay;
  logger: Logger;
};

export type TunnelTarget = {
  machineId: string;
  projectId: string;
  port: number;
};

/**
 * One connection to a port of a project (D-170), as a stream the HTTP client
 * can use for a socket. Its bytes go through the screen relay: the spawner
 * joins the session from inside the project. Node's HTTP client asks a socket
 * for these few methods; a tunnel has no use for them.
 */
class Tunnel extends Duplex {
  onWrite: (chunk: Uint8Array<ArrayBuffer>) => void = () => undefined;
  onEnd: () => void = () => undefined;

  override _read(): void {}

  override _write(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: (error?: Error | null) => void,
  ): void {
    this.onWrite(new Uint8Array(chunk));
    callback();
  }

  override _final(callback: (error?: Error | null) => void): void {
    this.onEnd();
    callback();
  }

  override _destroy(
    error: Error | null,
    callback: (error?: Error | null) => void,
  ): void {
    this.onEnd();
    callback(error);
  }

  setTimeout(): this {
    return this;
  }

  setNoDelay(): this {
    return this;
  }

  setKeepAlive(): this {
    return this;
  }

  ref(): this {
    return this;
  }

  unref(): this {
    return this;
  }
}

/** Opens a tunnel: bytes written before the spawner joins wait in the relay. */
export function openTunnel(deps: TunnelDeps, target: TunnelTarget): Duplex {
  const tunnel = new Tunnel();
  const sessionId = deps.relay.open({
    send: (data) => {
      tunnel.push(Buffer.from(data));
    },
    close: () => {
      tunnel.push(null);
    },
  });
  tunnel.onWrite = (chunk) => deps.relay.fromBrowser(sessionId, chunk);
  tunnel.onEnd = () => deps.relay.end(sessionId);
  deps.links
    .of(target.machineId)
    .request({
      type: "project.port.open",
      projectId: target.projectId,
      port: target.port,
      sessionId,
    })
    .catch((error: unknown) => {
      deps.logger.warn(
        { err: error, projectId: target.projectId, port: target.port },
        "Preview connection not opened",
      );
      tunnel.destroy(error instanceof Error ? error : new Error(String(error)));
    });
  return tunnel;
}
