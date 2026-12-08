import {
  type CreateVmAccount,
  type CreateVmMachine,
  createVmAccountSchema,
  createVmMachineSchema,
  type Machine,
  type VmAccount,
  type VmMachineStep,
  type VmProviderKind,
  type VmSize,
} from "@chagent/shared";
import { installStepKeys } from "./add-machine-model.ts";

/** How a provider's prices are given: Hetzner with VAT (D-162), DigitalOcean
 *  without (D-163), boat from its docs (D-164). */
export type PriceNote = "vatIncluded" | "taxExcluded" | "fromDocs";

export function priceNoteOf(kind: VmProviderKind): PriceNote {
  if (kind === "hetzner") return "vatIncluded";
  if (kind === "digitalocean") return "taxExcluded";
  return "fromDocs";
}

export type SizeRow = {
  id: string;
  cores: number;
  memoryGb: number;
  diskGb: number;
  /** Only shown when it is not the usual x86_64. */
  arm: boolean;
  hourly: string;
  monthly: string;
};

/** The regions where at least one size has a price, sorted. */
export function regionsOf(sizes: readonly VmSize[]): string[] {
  const regions = new Set(
    sizes.flatMap((size) => size.prices.map((p) => p.region)),
  );
  return [...regions].sort();
}

function money(value: number, currency: string, locale: string, max: number) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: max,
  }).format(value);
}

/**
 * The sizes offered in a region (any region when null: boat has one price),
 * cheapest first, with their prices written in the reader's language.
 */
export function sizeRows(
  sizes: readonly VmSize[],
  region: string | null,
  locale: string,
): SizeRow[] {
  return sizes
    .flatMap((size) => {
      const price =
        region === null
          ? size.prices[0]
          : size.prices.find((p) => p.region === region);
      return price === undefined ? [] : [{ size, price }];
    })
    .sort((left, right) => left.price.monthly - right.price.monthly)
    .map(({ size, price }) => ({
      id: size.id,
      cores: size.cores,
      memoryGb: size.memoryGb,
      diskGb: size.diskGb,
      arm: size.arch === "aarch64",
      hourly: money(price.hourly, size.currency, locale, 4),
      monthly: money(price.monthly, size.currency, locale, 2),
    }));
}

/** boat has no region: its sizes are chosen without one. */
export const hasRegions = (kind: VmProviderKind): boolean => kind !== "boat";

export type VmAccountForm = {
  kind: VmProviderKind;
  name: string;
  apiKeyRef: string;
};

/** The body that adds an account, or undefined while the form is incomplete. */
export function vmAccountBody(
  form: VmAccountForm,
): CreateVmAccount | undefined {
  const parsed = createVmAccountSchema.safeParse({
    kind: form.kind,
    name: form.name,
    apiKeyRef: form.apiKeyRef.trim(),
  });
  return parsed.success ? parsed.data : undefined;
}

export type VmMachineForm = {
  workspaceId: string;
  accountId: string;
  name: string;
  region: string;
  size: string;
  keyRef: string;
};

export const emptyVmMachineForm: VmMachineForm = {
  workspaceId: "",
  accountId: "",
  name: "",
  region: "",
  size: "",
  keyRef: "",
};

/** The form once an account is chosen: its defaults fill region and size. */
export function withAccount(
  form: VmMachineForm,
  account: VmAccount | undefined,
): VmMachineForm {
  return {
    ...form,
    accountId: account?.id ?? "",
    region: account?.region ?? "",
    size: account?.size ?? "",
  };
}

/** The body that creates the server, or undefined while the form is incomplete. */
export function vmMachineBody(
  form: VmMachineForm,
): CreateVmMachine | undefined {
  const parsed = createVmMachineSchema.safeParse({
    accountId: form.accountId,
    name: form.name,
    size: form.size,
    ...(form.region === "" ? {} : { region: form.region }),
    keyRef: form.keyRef.trim(),
  });
  return parsed.success ? parsed.data : undefined;
}

/** The accounts a server can be rented from: boat's VMs belong to projects. */
export function serverAccounts(accounts: readonly VmAccount[]): VmAccount[] {
  return accounts.filter((account) => account.kind !== "boat");
}

export const vmStepKeys = [
  "create",
  "boot",
  ...installStepKeys,
] as const satisfies readonly VmMachineStep["key"][];

export type VmStepKey = (typeof vmStepKeys)[number];

/** The state of each step; none is known before the route answers. */
export function vmStepStates(
  steps: readonly VmMachineStep[] | null,
): { key: VmStepKey; state: "pending" | "done" | "failed" }[] {
  return vmStepKeys.map((key) => {
    const state = steps?.find((step) => step.key === key)?.state;
    return {
      key,
      state: state === "done" || state === "failed" ? state : "pending",
    };
  });
}

/** Where the creation stopped: at the provider (nothing to retry here) or
 *  during chagent-node's installation (which can be run again). */
export function vmFailure(
  steps: readonly VmMachineStep[],
): { step: VmMachineStep; retryInstall: boolean } | null {
  const step = steps.find((entry) => entry.state === "failed");
  if (step === undefined) return null;
  return { step, retryInstall: step.key !== "create" && step.key !== "boot" };
}

/** The instance's machines, apart from boat's: each of those is one
 *  project's own VM, never chosen for another (D-164). */
export function splitMachines(machines: readonly Machine[]): {
  shared: Machine[];
  boat: Machine[];
} {
  return {
    shared: machines.filter((machine) => machine.vmKind !== "boat"),
    boat: machines.filter((machine) => machine.vmKind === "boat"),
  };
}
