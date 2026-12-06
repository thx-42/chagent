// @vitest-environment happy-dom
import type { Message } from "@chagent/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Composer } from "./composer.tsx";
import type { SendOptions } from "./send-flow.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const answered: Message = {
  id: "m1",
  authorMemberId: "agent",
  bodyMd: "Voici le plan.",
  runId: "r1",
  card: null,
  mentions: { members: [], files: [], skills: [] },
  createdAt: "2026-12-06T10:00:00.000Z",
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

function render() {
  const sent: { body: string; options: SendOptions }[] = [];
  const replies: (Message | undefined)[] = [];
  const root = document.createElement("div");
  document.body.append(root);
  act(() => {
    createRoot(root).render(
      <QueryClientProvider client={new QueryClient()}>
        <Composer
          label="Fil"
          reply={{ message: answered, name: "Minou" }}
          onReply={(message) => replies.push(message)}
          workingAgent="Minou"
          onSend={async (body, _mentions, options) => {
            sent.push({ body, options });
          }}
        />
      </QueryClientProvider>,
    );
  });
  const field = root.querySelector("textarea") as HTMLTextAreaElement;
  return { root, field, sent, replies };
}

function type(field: HTMLTextAreaElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  act(() => {
    setter?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function press(target: EventTarget, key: string) {
  act(() => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

test("a message leaves after two seconds, with its reply and delivery", async () => {
  const { field, sent, replies } = render();
  type(field, "Et le budget ?");
  press(field, "Enter");
  expect(field.value).toBe("");
  expect(sent).toHaveLength(0);
  await act(async () => vi.advanceTimersByTime(2000));
  expect(sent).toEqual([
    {
      body: "Et le budget ?",
      options: { replyToId: "m1", delivery: "later" },
    },
  ]);
  expect(replies).toEqual([undefined]);
});

test("Escape twice takes the message back into the field", async () => {
  const { root, field, sent, replies } = render();
  type(field, "Oups");
  press(field, "Enter");
  expect(root.textContent).toContain("Échap deux fois pour annuler");
  press(window, "Escape");
  press(window, "Escape");
  await act(async () => vi.advanceTimersByTime(3000));
  expect(sent).toHaveLength(0);
  expect(field.value).toBe("Oups");
  // The reply comes back with it.
  expect(replies).toEqual([undefined, answered]);
});
