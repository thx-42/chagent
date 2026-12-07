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
  reservedMemoryBytes: z.number().int().nonnegative(),
  updatedAt: z.string(),
});

export const machinesSchema = z.object({
  machines: z.array(machineSchema),
});

export type Machine = z.infer<typeof machineSchema>;
export type Machines = z.infer<typeof machinesSchema>;
export type MachineDescription = z.infer<typeof machineDescriptionSchema>;
export type MachineUsage = z.infer<typeof machineUsageSchema>;
