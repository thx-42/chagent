import { arch, hostname, totalmem } from "node:os";
import type { PickedFolder, ThisMac } from "@chagent/shared";
import {
  app,
  dialog,
  type IpcMainInvokeEvent,
  ipcMain,
  shell,
  type WebContents,
} from "electron";
import { z } from "zod";
import { type BridgeResult, bridgeChannels } from "../bridge-api.ts";
import { ChosenFolders, FolderError } from "./chosen-folders.ts";
import { logger } from "./log.ts";
import { LinkError, linkMac, loadLink, macDir, macFiles } from "./mac-link.ts";
import { NodeService } from "./node-service.ts";

export type Signed = { origin: string; token: string };

const idSchema = z.string().min(1).max(100);

/**
 * Réglages › Ce Mac, on the Mac's side (D-196): the page asks, this answers
 * only to the instance's own main frame, and only the person picks folders.
 */
export class ThisMacController {
  readonly #page: WebContents;
  readonly #signed: () => Signed | undefined;
  readonly #node = new NodeService(() => void this.#changed());
  #folders: ChosenFolders | undefined;
  #machineId: string | null = null;

  constructor(page: WebContents, signed: () => Signed | undefined) {
    this.#page = page;
    this.#signed = signed;
  }

  /** On sign-in: the Mac's link to this instance, and chagent-node if linked. */
  async open(origin: string): Promise<void> {
    this.#node.stop();
    const dir = macDir(app.getPath("userData"), origin);
    this.#folders = new ChosenFolders(macFiles(dir).folders);
    const link = await loadLink(dir);
    this.#machineId = link?.machineId ?? null;
    if (link !== undefined) this.#node.start(origin, dir);
  }

  close(): void {
    this.#node.stop();
    this.#folders = undefined;
    this.#machineId = null;
  }

  install(): void {
    this.#handle(bridgeChannels.thisMac, () => this.#state());
    this.#handle(bridgeChannels.link, () => this.#link());
    this.#handle(bridgeChannels.pick, () => this.#pick());
    this.#handle(bridgeChannels.drop, (path) =>
      this.#need().pick(z.string().min(1).parse(path)),
    );
    this.#handle(bridgeChannels.attach, async (ticket, projectId) => {
      await this.#need().attach(
        idSchema.parse(ticket),
        idSchema.parse(projectId),
      );
      return this.#changed();
    });
    this.#handle(bridgeChannels.forget, async (projectId) => {
      await this.#need().forget(idSchema.parse(projectId));
      return this.#changed();
    });
    this.#handle(bridgeChannels.show, async (projectId) => {
      const path = await this.#need().pathOf(idSchema.parse(projectId));
      if (path !== undefined) await shell.openPath(path);
    });
  }

  #handle(
    channel: string,
    run: (...args: unknown[]) => Promise<unknown>,
  ): void {
    ipcMain.handle(
      channel,
      async (event, ...args: unknown[]): Promise<BridgeResult> => {
        if (!this.#fromInstance(event)) return { ok: false, code: "denied" };
        try {
          return { ok: true, value: await run(...args) };
        } catch (error) {
          if (error instanceof FolderError || error instanceof LinkError) {
            return { ok: false, code: error.code };
          }
          logger.error({ err: error, channel }, "a Ce Mac call failed");
          return { ok: false, code: "failed" };
        }
      },
    );
  }

  /** Only the instance's top page: never a frame inside it, never another site. */
  #fromInstance(event: IpcMainInvokeEvent): boolean {
    const signed = this.#signed();
    const frame = event.senderFrame;
    return (
      signed !== undefined &&
      event.sender === this.#page &&
      frame !== null &&
      frame === this.#page.mainFrame &&
      new URL(frame.url).origin === signed.origin
    );
  }

  #need(): ChosenFolders {
    if (this.#folders === undefined) throw new LinkError("unreachable");
    return this.#folders;
  }

  async #link(): Promise<ThisMac> {
    const signed = this.#signed();
    if (signed === undefined) throw new LinkError("unreachable");
    const dir = macDir(app.getPath("userData"), signed.origin);
    const link = await linkMac({
      dir,
      origin: signed.origin,
      bearer: signed.token,
      computerName: computerName(),
    });
    this.#machineId = link.machineId;
    this.#node.start(signed.origin, dir);
    return this.#changed();
  }

  async #pick(): Promise<PickedFolder | null> {
    const chosen = await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"],
    });
    const path = chosen.filePaths[0];
    if (chosen.canceled || path === undefined) return null;
    return this.#need().pick(path);
  }

  async #state(): Promise<ThisMac> {
    return {
      appVersion: app.getVersion(),
      computerName: computerName(),
      system: {
        version: process.getSystemVersion(),
        arch: arch(),
        memoryBytes: totalmem(),
      },
      machineId: this.#machineId,
      node: this.#node.state,
      folders: (await this.#folders?.list()) ?? [],
    };
  }

  /** Tells the page, which redraws Ce Mac. */
  async #changed(): Promise<ThisMac> {
    const state = await this.#state();
    if (!this.#page.isDestroyed()) {
      this.#page.send(bridgeChannels.changed, state);
    }
    return state;
  }
}

/** `MacBook-Air-de-Teo.local` reads `MacBook-Air-de-Teo`. */
function computerName(): string {
  return hostname().replace(/\.local$/, "");
}
