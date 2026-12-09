import { contextBridge, ipcRenderer } from "electron";
import {
  type ConsentApi,
  consentChoiceSchema,
  consentRequestSchema,
  hostChannels,
} from "../host-api.ts";

const api: ConsentApi = {
  request: async () =>
    consentRequestSchema.parse(
      await ipcRenderer.invoke(hostChannels.consentRequest),
    ),
  answer: (choice) =>
    ipcRenderer.send(
      hostChannels.consentAnswer,
      consentChoiceSchema.parse(choice),
    ),
};

contextBridge.exposeInMainWorld("consent", api);
