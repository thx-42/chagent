import { contextBridge, ipcRenderer } from "electron";
import {
  type BannerApi,
  bannerStateSchema,
  hostChannels,
} from "../host-api.ts";

const api: BannerApi = {
  onState: (listener) => {
    ipcRenderer.on(hostChannels.bannerState, (_event, value: unknown) => {
      listener(bannerStateSchema.parse(value));
    });
  },
  stop: () => ipcRenderer.send(hostChannels.bannerStop),
};

contextBridge.exposeInMainWorld("banner", api);
