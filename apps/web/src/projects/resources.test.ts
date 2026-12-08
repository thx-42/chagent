import { expect, test } from "vitest";
import { resourcesBody, resourcesDraftOf, sizeFigures } from "./resources.ts";

const custom = (cpus: string, memoryMb: string, diskGb: string) => ({
  ...resourcesDraftOf("custom"),
  cpus,
  memoryMb,
  diskGb,
});

test("a landing page fits in half a CPU and 256 MB", () => {
  expect(resourcesBody(custom("0,5", "256", "2"))).toEqual({
    size: "custom",
    custom: {
      cpus: 0.5,
      memoryBytes: 256 * 1024 ** 2,
      diskBytes: 2 * 1024 ** 3,
    },
  });
});

test("figures outside quarters of a CPU or below 256 MB are refused", () => {
  expect(resourcesBody(custom("0.3", "256", "2"))).toBeUndefined();
  expect(resourcesBody(custom("1", "128", "2"))).toBeUndefined();
  expect(resourcesBody(custom("", "512", "2"))).toBeUndefined();
});

test("a preset sends its size alone", () => {
  expect(resourcesBody(resourcesDraftOf("small"))).toEqual({ size: "small" });
});

test("memory under 1 GB reads in megabytes, in the reader's language", () => {
  const small = {
    cpus: 0.5,
    memoryBytes: 256 * 1024 ** 2,
    diskBytes: 1024 ** 3,
  };
  expect(sizeFigures(small, "fr")).toMatchObject({
    cpus: "0,5",
    memory: "256",
    memoryUnit: "mb",
  });
});
