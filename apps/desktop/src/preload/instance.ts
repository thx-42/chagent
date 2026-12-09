import {
  type ChagentDesktop,
  pickedFolderSchema,
  type ThisMac,
  thisMacSchema,
  updateStateSchema,
  voiceStateSchema,
} from "@chagent/shared";
import { contextBridge, ipcRenderer, webUtils } from "electron";
import { z } from "zod";
import { type BridgeResult, bridgeChannels } from "../bridge-api.ts";

async function call<T>(
  schema: z.ZodType<T>,
  channel: string,
  ...args: unknown[]
): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, ...args)) as BridgeResult;
  if (!result.ok) throw new Error(result.code);
  return schema.parse(result.value);
}

const pickedOrNull = pickedFolderSchema.nullable();

/** `window.chagentDesktop`: the instance's page asks the Mac (D-196). */
const bridge: ChagentDesktop = {
  thisMac: () => call(thisMacSchema, bridgeChannels.thisMac),
  link: () => call(thisMacSchema, bridgeChannels.link),
  pickFolder: () => call(pickedOrNull, bridgeChannels.pick),
  folderOfDrop: async (file) => {
    // Only a file really dropped from the disk has a path: a page cannot make one up.
    const path = webUtils.getPathForFile(file);
    if (path === "") return null;
    return call(pickedOrNull, bridgeChannels.drop, path);
  },
  attachFolder: (ticket, projectId) =>
    call(thisMacSchema, bridgeChannels.attach, ticket, projectId),
  forgetFolder: (projectId) =>
    call(thisMacSchema, bridgeChannels.forget, projectId),
  openPermission: async (kind) => {
    const result = (await ipcRenderer.invoke(
      bridgeChannels.permission,
      kind,
    )) as BridgeResult;
    if (!result.ok) throw new Error(result.code);
  },
  showFolder: async (projectId) => {
    const result = (await ipcRenderer.invoke(
      bridgeChannels.show,
      projectId,
    )) as BridgeResult;
    if (!result.ok) throw new Error(result.code);
  },
  onChange: (listener) => {
    const relay = (_event: unknown, value: unknown) =>
      listener(thisMacSchema.parse(value) as ThisMac);
    ipcRenderer.on(bridgeChannels.changed, relay);
    return () => ipcRenderer.removeListener(bridgeChannels.changed, relay);
  },
  voice: () => call(voiceStateSchema, bridgeChannels.voice),
  installVoice: () => call(voiceStateSchema, bridgeChannels.installVoice),
  removeVoice: () => call(voiceStateSchema, bridgeChannels.removeVoice),
  transcribe: (samples) => call(z.string(), bridgeChannels.transcribe, samples),
  onVoice: (listener) => {
    const relay = (_event: unknown, value: unknown) =>
      listener(voiceStateSchema.parse(value));
    ipcRenderer.on(bridgeChannels.voiceChanged, relay);
    return () => ipcRenderer.removeListener(bridgeChannels.voiceChanged, relay);
  },
  update: () => call(updateStateSchema, bridgeChannels.update),
  restartToUpdate: async () => {
    await call(z.unknown(), bridgeChannels.restartToUpdate);
  },
  setAutoUpdate: (auto) =>
    call(updateStateSchema, bridgeChannels.setAutoUpdate, auto),
  onUpdate: (listener) => {
    const relay = (_event: unknown, value: unknown) =>
      listener(updateStateSchema.parse(value));
    ipcRenderer.on(bridgeChannels.updateChanged, relay);
    return () =>
      ipcRenderer.removeListener(bridgeChannels.updateChanged, relay);
  },
  onDictate: (listener) => {
    const relay = () => listener();
    ipcRenderer.on(bridgeChannels.dictate, relay);
    return () => ipcRenderer.removeListener(bridgeChannels.dictate, relay);
  },
};

contextBridge.exposeInMainWorld("chagentDesktop", bridge);
