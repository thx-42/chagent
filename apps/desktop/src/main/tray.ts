import { join } from "node:path";
import { app, Menu, nativeImage, Tray } from "electron";
import { t } from "../i18n.ts";
import type { Actions } from "./actions.ts";

let tray: Tray | undefined;

/** The cat in the menu bar: chagent stays there when its window is closed. */
export function installTray(
  actions: Actions,
  host: () => string | undefined,
): void {
  const icon = nativeImage.createFromPath(
    join(import.meta.dirname, "..", "assets", "trayTemplate.png"),
  );
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip(t("tray.tooltip"));
  const menu = () => {
    const current = host();
    return Menu.buildFromTemplate([
      ...(current === undefined
        ? []
        : [
            { label: t("tray.connected", { host: current }), enabled: false },
            { type: "separator" as const },
          ]),
      {
        label: t("tray.open"),
        accelerator: "CommandOrControl+0",
        click: actions.open,
      },
      { type: "separator" },
      { label: t("tray.switchInstance"), click: actions.switchInstance },
      {
        label: t("tray.settings"),
        accelerator: "CommandOrControl+,",
        enabled: current !== undefined,
        click: () => actions.go("/settings"),
      },
      {
        label: t("tray.quit"),
        accelerator: "CommandOrControl+Q",
        click: () => app.quit(),
      },
    ]);
  };
  // Built when opened, so it always shows the current instance.
  tray.on("click", () => tray?.popUpContextMenu(menu()));
  tray.on("right-click", () => tray?.popUpContextMenu(menu()));
}
