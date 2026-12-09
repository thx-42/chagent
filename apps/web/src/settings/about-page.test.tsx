// @vitest-environment happy-dom
import type { ChagentDesktop, UpdateState } from "@chagent/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test, vi } from "vitest";
import { AboutPage } from "./about-page.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  act(() => {
    for (const root of roots.splice(0)) root.unmount();
  });
  document.body.replaceChildren();
  delete window.chagentDesktop;
});

function update(overrides: Partial<UpdateState> = {}): UpdateState {
  return {
    current: "1.4.0",
    arch: "arm64",
    updatable: true,
    auto: true,
    next: null,
    ...overrides,
  };
}

function fakeBridge(initial: UpdateState) {
  let current = initial;
  let listener: ((state: UpdateState) => void) | null = null;
  const restartToUpdate = vi.fn(async () => undefined);
  const setAutoUpdate = vi.fn(async (auto: boolean) => {
    current = { ...current, auto };
    return current;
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
    voice: async () => ({ state: "absent", bytes: 0 }),
    installVoice: async () => ({ state: "absent", bytes: 0 }),
    removeVoice: async () => ({ state: "absent", bytes: 0 }),
    transcribe: async () => "",
    onVoice: () => () => undefined,
    update: async () => current,
    restartToUpdate,
    setAutoUpdate,
    onUpdate: (next) => {
      listener = next;
      return () => {
        listener = null;
      };
    },
    onDictate: () => () => undefined,
  };
  return {
    bridge,
    restartToUpdate,
    setAutoUpdate,
    emit(state: UpdateState) {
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
    instance.render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false } },
          })
        }
      >
        <AboutPage />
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

test("a ready update shows its version and restarts when asked", async () => {
  const fake = fakeBridge(
    update({
      next: { version: "1.4.1", notes: "Plus rapide.", state: "ready" },
    }),
  );
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(
    () => root.textContent?.includes("chagent 1.4.1 est prête") ?? false,
  );
  expect(root.textContent).toContain(
    "Téléchargée et vérifiée. Ton travail reprend où il était.",
  );
  await act(async () => {
    buttons(root, "Redémarrer")[0]?.click();
  });
  expect(fake.restartToUpdate).toHaveBeenCalledTimes(1);
});

test("turning the switch off asks the app to stop installing on its own", async () => {
  const fake = fakeBridge(update());
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(() => root.querySelector('[role="switch"]') !== null);
  await act(async () => {
    root.querySelector<HTMLInputElement>('[role="switch"]')?.click();
  });
  expect(fake.setAutoUpdate).toHaveBeenCalledWith(false);
});

test("a development build says it cannot update itself", async () => {
  const fake = fakeBridge(update({ updatable: false }));
  window.chagentDesktop = fake.bridge;
  const root = await show();
  await waitFor(
    () =>
      root.textContent?.includes(
        "Version de développement : pas de mise à jour automatique",
      ) ?? false,
  );
  expect(root.querySelector('[role="switch"]')).toBeNull();
});
