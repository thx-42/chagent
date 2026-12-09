import { describe, expect, it } from "vitest";
import {
  applyThemeChoice,
  readThemeChoice,
  THEME_STORAGE_KEY,
} from "./theme.ts";

function memoryStorage(initial?: string) {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(THEME_STORAGE_KEY, initial);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
    values,
  };
}

describe("readThemeChoice", () => {
  it("defaults to dark", () => {
    expect(readThemeChoice(memoryStorage())).toBe("dark");
    expect(readThemeChoice(memoryStorage("sepia"))).toBe("dark");
  });

  it("reads a stored choice", () => {
    expect(readThemeChoice(memoryStorage("dark"))).toBe("dark");
  });
});

describe("applyThemeChoice", () => {
  it("sets the theme and remembers it", () => {
    const storage = memoryStorage();
    const root = { dataset: {} as DOMStringMap };

    applyThemeChoice("light", root, storage);

    expect(root.dataset.theme).toBe("light");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("follows the device for system, and remembers it", () => {
    const storage = memoryStorage("dark");
    const root = { dataset: { theme: "dark" } as DOMStringMap };

    applyThemeChoice("system", root, storage);

    expect(root.dataset.theme).toBeUndefined();
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("system");
    expect(readThemeChoice(storage)).toBe("system");
  });
});
