import { z } from "zod";
import { spawnerResultSchemas } from "./computer.ts";

/** What a machine has, as the spawner describes it. */
export const machineDescriptionSchema =
  spawnerResultSchemas["machine.describe"];

/** What a machine uses now, sampled by the spawner. */
export const machineUsageSchema = spawnerResultSchemas["machine.usage"];

/** A place where projects' environments run, such as this server. */
export const machineSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["local", "ssh"]),
  state: z.enum(["online", "offline"]),
  description: machineDescriptionSchema.nullable(),
  usage: machineUsageSchema.nullable(),
  /** An SSH server's address, port and user; null for "this server". */
  host: z.string().nullable(),
  port: z.number().int().min(1).max(65_535).nullable(),
  username: z.string().nullable(),
  /** OpenSSH's form, such as "SHA256:…"; the server's identity once confirmed. */
  hostKeyFingerprint: z.string().nullable(),
  /** The workspace whose vault holds the machine's key. */
  workspaceId: z.string().nullable(),
  reservedMemoryBytes: z.number().int().nonnegative(),
  updatedAt: z.string(),
});

export const machinesSchema = z.object({
  machines: z.array(machineSchema),
});

/** What the probe of an SSH server found, before it is added. */
export const sshProbeResultSchema = z.object({
  /** OpenSSH's form, "SHA256:…": the human checks it before adding. */
  fingerprint: z.string(),
  os: z.string(),
  arch: z.string(),
  /** The Docker server version; null when Docker is absent. */
  docker: z.string().nullable(),
});

export const sshMachineCreatedSchema = z.object({ machine: machineSchema });

export type SshProbeResult = z.infer<typeof sshProbeResultSchema>;
export type Machine = z.infer<typeof machineSchema>;
export type Machines = z.infer<typeof machinesSchema>;
export type MachineDescription = z.infer<typeof machineDescriptionSchema>;
export type MachineUsage = z.infer<typeof machineUsageSchema>;
