// @vitest-environment happy-dom
import type { ChagentDesktop } from "@chagent/shared";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import type { Recording } from "./record.ts";
import { useDictation } from "./use-dictation.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mounted: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  act(() => {
    for (const root of mounted.splice(0)) root.unmount();
  });
  delete window.chagentDesktop;
  document.body.replaceChildren();
});

function fakeBridge(overrides: Partial<ChagentDesktop> = {}): ChagentDesktop {
  return {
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
    voice: async () => ({ state: "installed", bytes: 1 }),
    installVoice: async () => ({ state: "installed", bytes: 1 }),
    removeVoice: async () => ({ state: "absent", bytes: 1 }),
    transcribe: async () => "",
    onVoice: () => () => undefined,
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
    ...overrides,
  };
}

function fakeRecording(onCancel?: () => void): () => Promise<Recording> {
  return async () => ({
    stop: async () => new Float32Array([0.1]),
    cancel: () => onCancel?.(),
  });
}

function Probe({
  onText,
  start,
}: {
  onText: (text: string) => void;
  start: () => Promise<Recording>;
}) {
  const dictation = useDictation(onText, { startRecording: start });
  return (
    <>
      {dictation.available ? (
        <button type="button" onClick={dictation.toggle}>
          mic
        </button>
      ) : null}
      <output>{dictation.state}</output>
    </>
  );
}

function mount(
  onText: (text: string) => void,
  start: () => Promise<Recording>,
) {
  const element = document.createElement("div");
  document.body.append(element);
  const root = createRoot(element);
  mounted.push(root);
  act(() => {
    root.render(<Probe onText={onText} start={start} />);
  });
  return element;
}

async function flush(): Promise<void> {
  await act(async () => undefined);
}

test("keeps the mic hidden when the Mac has no dictation model", async () => {
  window.chagentDesktop = fakeBridge({
    voice: async () => ({ state: "absent", bytes: 0 }),
  });
  const root = mount(() => undefined, fakeRecording());
  await flush();
  expect(root.querySelector("button")).toBeNull();
});

test("a second click sends what the Mac transcribed", async () => {
  window.chagentDesktop = fakeBridge({
    transcribe: async () => " Réserve le train de 7 h 52 ",
  });
  const said: string[] = [];
  const root = mount((text) => said.push(text), fakeRecording());
  await flush();
  const click = async () => {
    await act(async () => {
      root.querySelector("button")?.click();
    });
  };
  await click();
  expect(root.querySelector("output")?.textContent).toBe("listening");
  await click();
  expect(said).toEqual(["Réserve le train de 7 h 52"]);
  expect(root.querySelector("output")?.textContent).toBe("idle");
});

test("Escape while listening cancels and sends nothing", async () => {
  window.chagentDesktop = fakeBridge();
  const said: string[] = [];
  let cancelled = 0;
  const root = mount(
    (text) => said.push(text),
    fakeRecording(() => {
      cancelled += 1;
    }),
  );
  await flush();
  await act(async () => {
    root.querySelector("button")?.click();
  });
  expect(root.querySelector("output")?.textContent).toBe("listening");
  act(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
  expect(cancelled).toBe(1);
  expect(said).toEqual([]);
  expect(root.querySelector("output")?.textContent).toBe("idle");
});

test("⌥Space starts the dictation, a second one sends it", async () => {
  let dictate: (() => void) | undefined;
  window.chagentDesktop = fakeBridge({
    transcribe: async () => "Ajoute le dentiste jeudi à 9 h",
    onDictate: (listener) => {
      dictate = listener;
      return () => undefined;
    },
  });
  const said: string[] = [];
  mount((text) => said.push(text), fakeRecording());
  await flush();
  await act(async () => {
    dictate?.();
  });
  await act(async () => {
    dictate?.();
  });
  expect(said).toEqual(["Ajoute le dentiste jeudi à 9 h"]);
});
