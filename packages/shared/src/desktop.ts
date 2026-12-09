import { z } from "zod";

/**
 * What the Mac app tells the instance's page about this Mac (D-196). Only the
 * Mac app's window has it, as `window.chagentDesktop`.
 */
export const chosenFolderSchema = z.object({
  projectId: z.string(),
  /** Shown with ~ for the home folder, such as `~/Code/kumo-web`. */
  path: z.string(),
  name: z.string(),
});

export const thisMacSchema = z.object({
  appVersion: z.string(),
  computerName: z.string(),
  system: z.object({
    /** macOS's version, such as `27.2`. */
    version: z.string(),
    arch: z.string(),
    memoryBytes: z.number(),
  }),
  /** The machine this Mac is on the instance, or null before it is linked. */
  machineId: z.string().nullable(),
  /** chagent-node, which runs the projects of the chosen folders. */
  node: z.enum(["off", "starting", "running", "failed"]),
  folders: z.array(chosenFolderSchema),
});

/** A folder the person just picked: `ticket` attaches it to the project made for it. */
export const pickedFolderSchema = z.object({
  ticket: z.string(),
  /** The folder's name, to suggest a project name. */
  name: z.string(),
  path: z.string(),
});

export const desktopErrorCodeSchema = z.enum([
  /** Linking a Mac makes a machine: only an administrator can. */
  "not-admin",
  "unreachable",
  /** The ticket is unknown or used: pick the folder again. */
  "ticket",
  "not-folder",
  /** Dictation's model is not installed. */
  "no-voice",
  /** The call did not come from the instance's own page. */
  "denied",
  "failed",
]);

/** Dictation's model on this Mac (D-197): downloaded on demand. */
export const voiceStateSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("absent"), bytes: z.number() }),
  z.object({
    state: z.literal("installing"),
    done: z.number(),
    total: z.number(),
  }),
  z.object({ state: z.literal("installed"), bytes: z.number() }),
  z.object({
    state: z.literal("failed"),
    reason: z.enum(["download", "checksum", "extract"]),
  }),
]);

export type ChosenFolder = z.infer<typeof chosenFolderSchema>;
export type VoiceState = z.infer<typeof voiceStateSchema>;
export type ThisMac = z.infer<typeof thisMacSchema>;
export type PickedFolder = z.infer<typeof pickedFolderSchema>;
export type DesktopErrorCode = z.infer<typeof desktopErrorCodeSchema>;

/** `window.chagentDesktop`, in the Mac app only. Failures reject with an Error whose message is a DesktopErrorCode. */
export type ChagentDesktop = {
  thisMac(): Promise<ThisMac>;
  /** Makes this Mac a machine of the instance and starts chagent-node. */
  link(): Promise<ThisMac>;
  /** The native folder picker; null when the person cancels. */
  pickFolder(): Promise<PickedFolder | null>;
  /** A folder dropped on the page; null when what was dropped is not a folder. */
  folderOfDrop(file: File): Promise<PickedFolder | null>;
  /** The project made for a picked folder now runs in that folder. */
  attachFolder(ticket: string, projectId: string): Promise<ThisMac>;
  /** The project no longer runs in the folder; the folder is left as it is. */
  forgetFolder(projectId: string): Promise<ThisMac>;
  /** Shows the folder in the Finder. */
  showFolder(projectId: string): Promise<void>;
  onChange(listener: (mac: ThisMac) => void): () => void;
  voice(): Promise<VoiceState>;
  /** Downloads dictation's model; progress comes through onVoice. */
  installVoice(): Promise<VoiceState>;
  removeVoice(): Promise<VoiceState>;
  /** Mono samples at 16 kHz, from the page's microphone. */
  transcribe(samples: Float32Array): Promise<string>;
  onVoice(listener: (state: VoiceState) => void): () => void;
  /** ⌥Space, anywhere on the Mac: start dictating, or send what was said. */
  onDictate(listener: () => void): () => void;
};
