// @vitest-environment happy-dom
import type { ChagentDesktop, VoiceState } from "@chagent/shared";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { VoicePage } from "./voice-page.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  act(() => {
    for (const root of roots.splice(0)) root.unmount();
  });
  document.body.replaceChildren();
  delete window.chagentDesktop;
  localStorage.clear();
});

function fakeBridge(initial: VoiceState) {
  let listener: ((state: VoiceState) => void) | null = null;
  const installVoice = vi.fn(async () => initial);
  const removeVoice = vi.fn(async (): Promise<VoiceState> => {
    return {
      state: "absent",
      bytes: initial.state === "absent" ? initial.bytes : 0,
    };
  });
  const bridge: ChagentDesktop = {
    thisMac: async () => {
      throw new Error("unused");
    },
    link: async () => {
      throw new Error("unused");
    },
    pickFolder: async () => null,
    folderOfDrop: async () => null,
    attachFolder: async () => {
      throw new Error("unused");
    },
    forgetFolder: async () => {
      throw new Error("unused");
    },
    openPermission: async () => undefined,
    showFolder: async () => undefined,
    onChange: () => () => undefined,
    voice: async () => initial,
    installVoice,
    removeVoice,
    transcribe: async () => "",
    onVoice: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
    update: async () => ({
      current: "1.4.0",
      arch: "arm64",
      updatable: true,
      auto: true,
      next: null,
    }),
    restartToUpdate: async () => undefined,
    setAutoUpdate: async () => ({
      current: "1.4.0",
      arch: "arm64",
      updatable: true,
      auto: true,
      next: null,
    }),
    onUpdate: () => () => undefined,
    onDictate: () => () => undefined,
  };
  return {
    bridge,
    installVoice,
    removeVoice,
    emit(state: VoiceState) {
      act(() => listener?.(state));
    },
  };
}

async function show(): Promise<HTMLElement> {
  const root = document.createElement("div");
  document.body.append(root);
  await act(async () => {
    const instance = createRoot(root);
    roots.push(instance);
    instance.render(<VoicePage />);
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

test("an absent model installs when Installer is clicked", async () => {
  const fake = fakeBridge({ state: "absent", bytes: 670_000_000 });
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(() => buttons(root, "Installer").length === 1);
  await act(async () => {
    buttons(root, "Installer")[0]?.click();
  });
  expect(fake.installVoice).toHaveBeenCalledTimes(1);
});

test("download progress shows the percentage", async () => {
  const fake = fakeBridge({ state: "absent", bytes: 670_000_000 });
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(() => buttons(root, "Installer").length === 1);
  fake.emit({ state: "installing", done: 50, total: 100 });
  await waitFor(() => root.querySelector('[role="progressbar"]') !== null);
  expect(
    root.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
  ).toBe("50");
  expect(root.textContent).toContain("50 %");
});

test("an installed model is removed when Retirer is clicked", async () => {
  const fake = fakeBridge({ state: "installed", bytes: 670_000_000 });
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(() => buttons(root, "Retirer").length === 1);
  await act(async () => {
    buttons(root, "Retirer")[0]?.click();
  });
  expect(fake.removeVoice).toHaveBeenCalledTimes(1);
});

test("a failed install with a bad checksum says so", async () => {
  const fake = fakeBridge({ state: "failed", reason: "checksum" });
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(
    () =>
      root.textContent?.includes(
        "Le fichier reçu n’est pas le bon : il a été supprimé.",
      ) ?? false,
  );
  expect(buttons(root, "Réessayer")).toHaveLength(1);
});
