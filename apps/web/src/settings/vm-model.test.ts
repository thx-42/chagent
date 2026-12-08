import type { Machine, VmSize } from "@chagent/shared";
import { expect, test } from "vitest";
import {
  emptyVmMachineForm,
  priceNoteOf,
  regionsOf,
  sizeRows,
  splitMachines,
  vmFailure,
  vmMachineBody,
  vmStepStates,
  withAccount,
} from "./vm-model.ts";

const size = (id: string, prices: [string, number, number][]): VmSize => ({
  id,
  cores: 2,
  memoryGb: 4,
  diskGb: 80,
  arch: id.startsWith("cax") ? "aarch64" : "x86_64",
  currency: "EUR",
  prices: prices.map(([region, hourly, monthly]) => ({
    region,
    hourly,
    monthly,
  })),
});

const sizes = [
  size("cpx22", [
    ["fsn1", 0.0128, 7.99],
    ["ash", 0.016, 9.99],
  ]),
  size("cax11", [["fsn1", 0.0064, 3.99]]),
];

test("rows keep the region's sizes, cheapest first, priced in the reader's language", () => {
  expect(regionsOf(sizes)).toEqual(["ash", "fsn1"]);
  const rows = sizeRows(sizes, "fsn1", "fr");
  expect(rows.map((row) => [row.id, row.arm])).toEqual([
    ["cax11", true],
    ["cpx22", false],
  ]);
  expect(rows[1]?.monthly).toBe("7,99 €");
  expect(rows[1]?.hourly).toBe("0,0128 €");
  expect(sizeRows(sizes, "ash", "en").map((row) => row.monthly)).toEqual([
    "€9.99",
  ]);
});

test("each provider says how its prices are given", () => {
  expect(priceNoteOf("hetzner")).toBe("vatIncluded");
  expect(priceNoteOf("digitalocean")).toBe("taxExcluded");
  expect(priceNoteOf("boat")).toBe("fromDocs");
});

test("an account's defaults fill the form, which then makes the request body", () => {
  const form = withAccount(
    { ...emptyVmMachineForm, name: "build", keyRef: "{{vault:deploy}}" },
    {
      id: "a1",
      workspaceId: "ws",
      kind: "hetzner",
      name: "Perso",
      apiKeyRef: "{{vault:hetzner}}",
      region: "fsn1",
      size: "cpx22",
      sleepAfterHours: 24,
    },
  );
  expect(vmMachineBody(form)).toEqual({
    accountId: "a1",
    name: "build",
    size: "cpx22",
    region: "fsn1",
    keyRef: "{{vault:deploy}}",
  });
  expect(vmMachineBody({ ...form, size: "" })).toBeUndefined();
  expect(vmMachineBody({ ...form, keyRef: "secret" })).toBeUndefined();
});

test("steps start pending; a failure at the provider cannot be retried here", () => {
  expect(vmStepStates(null).every((step) => step.state === "pending")).toBe(
    true,
  );
  const boot = [
    { key: "create" as const, state: "done" as const },
    { key: "boot" as const, state: "failed" as const, detail: "timeout" },
  ];
  expect(
    vmStepStates(boot)
      .slice(0, 3)
      .map((step) => step.state),
  ).toEqual(["done", "failed", "pending"]);
  expect(vmFailure(boot)?.retryInstall).toBe(false);
  expect(
    vmFailure([...boot.slice(0, 1), { key: "docker", state: "failed" }])
      ?.retryInstall,
  ).toBe(true);
});

test("boat project VMs are set apart from the machines to choose", () => {
  const machines = [
    { id: "m1", vmKind: null },
    { id: "m2", vmKind: "hetzner" },
    { id: "m3", vmKind: "boat" },
  ] as Machine[];
  const { shared, boat } = splitMachines(machines);
  expect(shared.map((machine) => machine.id)).toEqual(["m1", "m2"]);
  expect(boat.map((machine) => machine.id)).toEqual(["m3"]);
});
