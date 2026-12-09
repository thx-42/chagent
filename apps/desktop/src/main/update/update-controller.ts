import { join } from "node:path";
import { app, type WebContents } from "electron";
import { z } from "zod";
import { bridgeChannels } from "../../bridge-api.ts";
import { handleBridge, type Signed } from "../bridge-handler.ts";
import { logger } from "../log.ts";
import { Updater } from "./updater.ts";

/** Réglages › À propos, on the Mac's side (D-199). */
export function installUpdates(
  page: WebContents,
  signed: () => Signed | undefined,
): Updater {
  const updater = new Updater(
    join(app.getPath("userData"), "updates"),
    (state) => {
      if (!page.isDestroyed()) page.send(bridgeChannels.updateChanged, state);
    },
  );
  const handle = (
    channel: string,
    run: (...args: unknown[]) => Promise<unknown>,
  ) => handleBridge(page, signed, channel, run);
  handle(bridgeChannels.update, async () => updater.state());
  handle(bridgeChannels.restartToUpdate, () => updater.install(true));
  handle(bridgeChannels.setAutoUpdate, (auto) =>
    updater.setAuto(z.boolean().parse(auto)),
  );
  // A ready update is put in place as the app quits, when the person wants that.
  let installing = false;
  app.on("before-quit", (event) => {
    const state = updater.state();
    if (installing || !state.auto || state.next?.state !== "ready") return;
    installing = true;
    event.preventDefault();
    void updater
      .install(false)
      .catch((error: unknown) =>
        logger.error({ err: error }, "the update could not be installed"),
      )
      .finally(() => app.quit());
  });
  void updater.start();
  return updater;
}
