import { expect, test } from "vitest";
import { type BridgeCall, localStorageCall } from "./bridge-host.ts";

/** The Web Storage contract, over a Map: Node has no localStorage here. */
class MemoryStorage implements Storage {
  readonly #items = new Map<string, string>();
  get length() {
    return this.#items.size;
  }
  clear() {
    this.#items.clear();
  }
  getItem(key: string) {
    return this.#items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.#items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.#items.delete(key);
  }
  setItem(key: string, value: string) {
    this.#items.set(key, value);
  }
}

const call = (
  method: BridgeCall["method"],
  args: Omit<BridgeCall["args"], "scope">,
): BridgeCall => ({
  chagent: "call",
  id: 1,
  method,
  args: { scope: "me", ...args },
});

test("a visitor's data stays under its artifact's prefix in the browser", () => {
  const storage = new MemoryStorage();
  storage.setItem("theme", "dark");
  const run = (slug: string, made: BridgeCall) =>
    localStorageCall(storage, slug, made);
  run("q7Kx", call("storage.set", { key: "bailleur", value: { nom: "Teo" } }));
  run("q7Kx", call("storage.set", { key: "loyer", value: 845 }));
  run("other", call("storage.set", { key: "loyer", value: 1 }));
  expect(run("q7Kx", call("storage.get", { key: "bailleur" }))).toEqual({
    nom: "Teo",
  });
  expect(run("q7Kx", call("storage.list", {}))).toEqual(["bailleur", "loyer"]);
  run("q7Kx", call("storage.delete", { key: "loyer" }));
  expect(run("q7Kx", call("storage.get", { key: "loyer" }))).toBeNull();
  expect(run("other", call("storage.get", { key: "loyer" }))).toBe(1);
  expect(storage.getItem("theme")).toBe("dark");
});
