// @vitest-environment happy-dom
import type {
  ChagentDesktop,
  ChosenFolder,
  Project,
  ThisMac,
} from "@chagent/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { ThisMacPanel } from "./this-mac-page.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(() => {
  document.body.replaceChildren();
  delete window.chagentDesktop;
});

const gibibyte = 1024 ** 3;

function mac(overrides: Partial<ThisMac> = {}): ThisMac {
  return {
    appVersion: "1.4.0",
    computerName: "MacBook Air de Teo",
    system: { version: "27.2", arch: "arm64", memoryBytes: 8 * gibibyte },
    machineId: null,
    node: "off",
    folders: [],
    ...overrides,
  };
}

function folder(projectId: string, name: string, path: string): ChosenFolder {
  return { projectId, name, path };
}

function fakeBridge(initial: ThisMac) {
  let current = initial;
  const listeners = new Set<(mac: ThisMac) => void>();
  const forgotten: string[] = [];
  let links = 0;
  const publish = (next: ThisMac) => {
    current = next;
    for (const listener of listeners) listener(next);
  };
  const bridge: ChagentDesktop = {
    thisMac: async () => current,
    link: async () => {
      links += 1;
      publish(mac({ machineId: "m1", node: "running" }));
      return current;
    },
    pickFolder: async () => null,
    folderOfDrop: async () => null,
    attachFolder: async (_ticket, projectId) => {
      publish({
        ...current,
        folders: [
          ...current.folders,
          folder(projectId, "Nouveau", "~/Nouveau"),
        ],
      });
      return current;
    },
    forgetFolder: async (projectId) => {
      forgotten.push(projectId);
      publish({
        ...current,
        folders: current.folders.filter(
          (entry) => entry.projectId !== projectId,
        ),
      });
      return current;
    },
    showFolder: async () => undefined,
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    voice: async () => ({ state: "absent", bytes: 0 }),
    installVoice: async () => ({ state: "absent", bytes: 0 }),
    removeVoice: async () => ({ state: "absent", bytes: 0 }),
    transcribe: async () => "",
    onVoice: () => () => undefined,
    onDictate: () => () => undefined,
  };
  return { bridge, forgotten, linked: () => links };
}

const unusableProject = async (): Promise<Project> => {
  throw new Error("no project here");
};

async function show(node: ReactNode): Promise<HTMLElement> {
  const root = document.createElement("div");
  document.body.append(root);
  await act(async () => {
    createRoot(root).render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false } },
          })
        }
      >
        {node}
      </QueryClientProvider>,
    );
  });
  return root;
}

function buttons(root: HTMLElement, label: string): HTMLButtonElement[] {
  return [...root.querySelectorAll("button")].filter(
    (button) => button.textContent === label,
  );
}

async function waitFor(check: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (check()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  throw new Error("timed out");
}

test("an unlinked Mac can be linked, then shows its folders", async () => {
  const fake = fakeBridge(mac());
  window.chagentDesktop = fake.bridge;
  const root = await show(
    <ThisMacPanel
      workspaceId="w1"
      createProject={unusableProject}
      deleteProject={async () => undefined}
      startProject={async () => undefined}
      onOpenProject={() => undefined}
    />,
  );
  await waitFor(() => buttons(root, "Relier ce Mac").length === 1);
  await act(async () => {
    buttons(root, "Relier ce Mac")[0]?.click();
  });
  await waitFor(() => root.textContent?.includes("Dossiers") ?? false);
  expect(fake.linked()).toBe(1);
});

test("a linked Mac lists the name and path of each folder", async () => {
  const fake = fakeBridge(
    mac({
      machineId: "m1",
      node: "running",
      folders: [
        folder("p1", "kumo-web", "~/Code/kumo-web"),
        folder("p2", "Factures 2026", "~/Documents/Factures 2026"),
      ],
    }),
  );
  window.chagentDesktop = fake.bridge;
  const root = await show(
    <ThisMacPanel
      workspaceId="w1"
      createProject={unusableProject}
      deleteProject={async () => undefined}
      startProject={async () => undefined}
      onOpenProject={() => undefined}
    />,
  );
  await waitFor(() => root.textContent?.includes("kumo-web") ?? false);
  expect(root.textContent).toContain("~/Code/kumo-web");
  expect(root.textContent).toContain("Factures 2026");
  expect(root.textContent).toContain("~/Documents/Factures 2026");
});

test("removing a folder deletes its project, then forgets the folder", async () => {
  const fake = fakeBridge(
    mac({
      machineId: "m1",
      node: "running",
      folders: [
        folder("p1", "kumo-web", "~/Code/kumo-web"),
        folder("p2", "Factures 2026", "~/Documents/Factures 2026"),
      ],
    }),
  );
  window.chagentDesktop = fake.bridge;
  const confirmed = window.confirm;
  window.confirm = () => true;
  try {
    const deleted: string[] = [];
    const root = await show(
      <ThisMacPanel
        workspaceId="w1"
        createProject={unusableProject}
        startProject={async () => undefined}
        deleteProject={async (projectId) => {
          // The project is deleted before the folder is forgotten.
          expect(fake.forgotten).toEqual([]);
          deleted.push(projectId);
        }}
        onOpenProject={() => undefined}
      />,
    );
    await waitFor(() => buttons(root, "Retirer").length === 2);
    await act(async () => {
      buttons(root, "Retirer")[0]?.click();
    });
    await waitFor(() => fake.forgotten.length === 1);
    expect(fake.forgotten).toEqual(["p1"]);
    expect(deleted).toEqual(["p1"]);
  } finally {
    window.confirm = confirmed;
  }
});
