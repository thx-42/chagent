import { expect, test } from "vitest";
import type { TabsState } from "./tabs-model.ts";
import {
  activateTab,
  activeTab,
  closeTab,
  cycleTab,
  focusOrReplace,
  followNavigation,
  initialTabs,
  loadTabs,
  MAX_TABS,
  openTab,
  saveTabs,
} from "./tabs-model.ts";

function tabs(activeId: string, ...entries: [string, string][]): TabsState {
  return {
    tabs: entries.map(([id, href]) => ({ id, href })),
    activeId,
  };
}

const sample = tabs("b", ["a", "/"], ["b", "/rooms"], ["c", "/settings"]);

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

test("followNavigation points the active tab at the new href", () => {
  const next = followNavigation(sample, "/new");
  expect(next.tabs.map((tab) => tab.href)).toEqual(["/", "/new", "/settings"]);
  expect(next.activeId).toBe("b");
});

test("followNavigation returns the same state when the href is unchanged", () => {
  expect(followNavigation(sample, "/rooms")).toBe(sample);
});

test("openTab appends the new tab last and activates it", () => {
  const next = openTab(sample, "/new", () => "d");
  expect(next.tabs.map((tab) => tab.id)).toEqual(["a", "b", "c", "d"]);
  expect(next.activeId).toBe("d");
});

test("openTab does not exceed MAX_TABS", () => {
  const full = tabs(
    "t0",
    ...Array.from(
      { length: MAX_TABS },
      (_, index) => [`t${index}`, `/page-${index}`] as [string, string],
    ),
  );
  const next = openTab(full, "/extra", () => "overflow");
  expect(next.tabs).toHaveLength(MAX_TABS);
  expect(next.tabs.some((tab) => tab.id === "overflow")).toBe(false);
  expect(activeTab(next).href).toBe("/extra");
});

test("focusOrReplace activates an existing tab showing the href", () => {
  const next = focusOrReplace(sample, "/settings");
  expect(next.activeId).toBe("c");
  expect(next.tabs).toBe(sample.tabs);
});

test("focusOrReplace replaces the active tab href when no tab shows it", () => {
  const next = focusOrReplace(sample, "/new");
  expect(activeTab(next).href).toBe("/new");
  expect(next.tabs.map((tab) => tab.href)).toEqual(["/", "/new", "/settings"]);
});

test("activateTab activates a known tab and ignores unknown ids", () => {
  expect(activateTab(sample, "c").activeId).toBe("c");
  expect(activateTab(sample, "missing")).toBe(sample);
});

test("closeTab closes the active tab and activates its left neighbour", () => {
  const next = closeTab(sample, "b");
  expect(next.tabs.map((tab) => tab.id)).toEqual(["a", "c"]);
  expect(next.activeId).toBe("a");
});

test("closeTab closes the first tab and activates the new first", () => {
  const start = tabs("a", ["a", "/"], ["b", "/rooms"], ["c", "/settings"]);
  const next = closeTab(start, "a");
  expect(next.activeId).toBe("b");
  expect(next.tabs.map((tab) => tab.id)).toEqual(["b", "c"]);
});

test("closeTab never closes the last tab and ignores unknown ids", () => {
  const only = initialTabs("/", () => "only");
  expect(closeTab(only, "only")).toBe(only);
  expect(closeTab(sample, "missing")).toBe(sample);
});

test("cycleTab wraps forward from the last tab to the first", () => {
  const start = tabs("c", ["a", "/"], ["b", "/rooms"], ["c", "/settings"]);
  expect(cycleTab(start, 1).activeId).toBe("a");
});

test("cycleTab wraps backward from the first tab to the last", () => {
  const start = tabs("a", ["a", "/"], ["b", "/rooms"], ["c", "/settings"]);
  expect(cycleTab(start, -1).activeId).toBe("c");
});

test("saveTabs and loadTabs round-trip a state", () => {
  const storage = memoryStorage();
  saveTabs(storage, "tabs", sample);
  expect(loadTabs(storage, "tabs")).toEqual(sample);
  expect(loadTabs(storage, "missing")).toBeUndefined();
});

test("loadTabs rejects invalid saved states", () => {
  const storage = memoryStorage();
  const valid = { tabs: [{ id: "a", href: "/" }], activeId: "a" };
  const broken = [
    "{not json",
    JSON.stringify({ ...valid, tabs: [{ id: "a", href: "//evil.com" }] }),
    JSON.stringify({ ...valid, tabs: [{ id: "a", href: "https://x" }] }),
    JSON.stringify({ ...valid, activeId: "missing" }),
  ];
  for (const raw of broken) {
    storage.setItem("tabs", raw);
    expect(loadTabs(storage, "tabs")).toBeUndefined();
  }
});
