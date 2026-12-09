// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { type useDraft as UseDraft, useDraft } from "./use-draft.ts";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(() => {
  document.body.replaceChildren();
});

type Draft = ReturnType<typeof UseDraft>;

const box: {
  draft: Draft | undefined;
  onSend: (body: string) => Promise<void>;
} = {
  draft: undefined,
  onSend: async () => undefined,
};

function Probe() {
  box.draft = useDraft(undefined, (body) => box.onSend(body));
  return null;
}

/** Mounts the hook as a component does and hands back what it returns. */
function mount(onSend: (body: string) => Promise<void>) {
  box.onSend = onSend;
  const root = document.createElement("div");
  document.body.append(root);
  act(() => createRoot(root).render(<Probe />));
  return () => {
    if (box.draft === undefined) throw new Error("not mounted");
    return box.draft;
  };
}

test("a labelled note travels with the message, then leaves the draft", async () => {
  const sent: string[] = [];
  const draft = mount(async (body) => void sent.push(body));
  act(() => {
    draft().setText("Regarde ce bouton");
    draft().addChip({
      label: "button.slot",
      text: "Élément pointé : button.slot",
    });
  });
  expect(draft().chips).toHaveLength(1);
  await act(async () => draft().submit());
  expect(sent).toEqual(["Regarde ce bouton\n\nÉlément pointé : button.slot"]);
  expect(draft().chips).toEqual([]);
});

test("a note alone is enough to send, and a refused send brings it back", async () => {
  const draft = mount(async () => {
    throw new Error("refusé");
  });
  act(() => draft().addChip({ label: "a.ts:3", text: "Commentaire sur a.ts" }));
  expect(draft().ready).toBe(true);
  await act(async () => draft().submit());
  expect(draft().chips.map((chip) => chip.label)).toEqual(["a.ts:3"]);
  expect(draft().error).toBeDefined();
});

test("what was dictated joins the written text before leaving", async () => {
  const sent: string[] = [];
  const draft = mount(async (body) => void sent.push(body));
  act(() => draft().setText("Et aussi"));
  await act(async () => draft().submitDictation("le train de 7 h 52"));
  expect(sent).toEqual(["Et aussi le train de 7 h 52"]);
  expect(draft().text).toBe("");
});
