import { z } from "zod";
import {
  installStepSchema,
  machineSchema,
  vmProviderKindSchema,
} from "./machine.ts";

/** A `{{vault:name}}` reference to an item of the clicker's vault (D-155). */
const vaultReference = z
  .string()
  .regex(/^\{\{vault:[a-z0-9][a-z0-9_-]{0,63}\}\}$/);

/** A workspace's account at a VM provider; its API key stays in the vault. */
export const vmAccountSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  kind: vmProviderKindSchema,
  name: z.string(),
  apiKeyRef: z.string(),
  /** The provider's region and size used when none is chosen. */
  region: z.string().nullable(),
  size: z.string().nullable(),
  /** A rented server with no started project sleeps after this many hours (D-149). */
  sleepAfterHours: z.int().positive(),
});

export const vmAccountsSchema = z.object({
  accounts: z.array(vmAccountSchema),
});

/** The providers wired so far (Hetzner Cloud, DigitalOcean, boat.dev, 14e). */
export const createVmAccountSchema = z.strictObject({
  kind: z.enum(["hetzner", "digitalocean", "boat"]),
  name: z.string().trim().min(1).max(100),
  apiKeyRef: vaultReference,
  region: z.string().trim().min(1).max(64).nullable().default(null),
  size: z.string().trim().min(1).max(64).nullable().default(null),
  sleepAfterHours: z.int().min(1).max(720).optional(),
});

/** One provider machine's running hours in a month, and their estimated cost. */
export const vmMachineHoursSchema = z.object({
  /** Null once the machine was deleted: its hours still count. */
  machineId: z.string().nullable(),
  name: z.string(),
  hours: z.number().nonnegative(),
  /** Hours × the hourly price read at creation; null when no price was known. */
  cost: z.number().nonnegative().nullable(),
  currency: z.string().nullable(),
  /** The machine's state now; null once it was deleted. */
  state: z.enum(["online", "offline", "asleep"]).nullable(),
  /** Its account's sleep delay (Hetzner, DigitalOcean); null elsewhere. */
  sleepAfterHours: z.int().positive().nullable(),
});

/** A workspace's provider hours for one calendar month (D-138). */
export const vmUsageSchema = z.object({
  /** "YYYY-MM", at the server's time. */
  month: z.string(),
  machines: z.array(vmMachineHoursSchema),
  hours: z.number().nonnegative(),
  /** The estimated cost by currency (EUR at Hetzner, USD elsewhere). */
  costs: z.array(z.object({ currency: z.string(), amount: z.number() })),
  /** The monthly cap; null means none. */
  cap: z.int().positive().nullable(),
});

/** What an owner may change on an account: its defaults and its sleep delay (D-165). */
export const updateVmAccountSchema = z
  .strictObject({
    region: z.string().trim().min(1).max(64).nullable(),
    size: z.string().trim().min(1).max(64).nullable(),
    sleepAfterHours: z.int().min(1).max(720),
  })
  .partial();

/** A size's price in one region, as the provider's API gives it (VAT included where the API gives it). */
export const vmPriceSchema = z.object({
  region: z.string(),
  hourly: z.number().nonnegative(),
  monthly: z.number().nonnegative(),
});

/** A server size a provider offers, with its prices. */
export const vmSizeSchema = z.object({
  id: z.string(),
  cores: z.number().positive(),
  memoryGb: z.number().positive(),
  diskGb: z.number().nonnegative(),
  arch: z.enum(["x86_64", "aarch64"]),
  /** ISO 4217, such as "EUR". */
  currency: z.string(),
  prices: z.array(vmPriceSchema),
});

export const vmSizesSchema = z.object({ sizes: z.array(vmSizeSchema) });

/** Creates a server at a provider, then makes it an SSH machine. */
export const createVmMachineSchema = z.strictObject({
  accountId: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  size: z.string().trim().min(1).max(64),
  region: z.string().trim().min(1).max(64).optional(),
  /** The SSH key chagent connects with, from the clicker's vault. */
  keyRef: vaultReference,
});

/** One step of a provider's server becoming a machine, then chagent-node's install. */
export const vmMachineStepSchema = z.object({
  key: z.union([z.enum(["create", "boot"]), installStepSchema.shape.key]),
  state: installStepSchema.shape.state,
  detail: z.string().optional(),
});

export const vmMachineCreatedSchema = z.object({
  machine: machineSchema,
  steps: z.array(vmMachineStepSchema),
});

export type VmProviderKind = z.infer<typeof vmProviderKindSchema>;
export type VmAccount = z.infer<typeof vmAccountSchema>;
export type CreateVmAccount = z.infer<typeof createVmAccountSchema>;
export type UpdateVmAccount = z.infer<typeof updateVmAccountSchema>;
export type VmMachineHours = z.infer<typeof vmMachineHoursSchema>;
export type VmUsage = z.infer<typeof vmUsageSchema>;
export type VmSize = z.infer<typeof vmSizeSchema>;
export type CreateVmMachine = z.infer<typeof createVmMachineSchema>;
export type VmMachineStep = z.infer<typeof vmMachineStepSchema>;
export type VmMachineCreated = z.infer<typeof vmMachineCreatedSchema>;
