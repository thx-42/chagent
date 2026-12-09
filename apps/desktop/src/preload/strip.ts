import { contextBridge, ipcRenderer } from "electron";
import { type StripStatus, stripChannel } from "../main/strip-status.ts";

contextBridge.exposeInMainWorld("strip", {
  onStatus: (listener: (status: StripStatus) => void) =>
    ipcRenderer.on(stripChannel, (_event, status: StripStatus) =>
      listener(status),
    ),
});
