// An agent hands its computer over to the human and waits for them.
import { afterEach, expect, test } from "vitest";
import { cleanUp, post, server, setUp, state } from "./testing-delegation.ts";

afterEach(cleanUp);

const handover = (input: Record<string, string>) => ({
  text: "Il me faut ton aide.",
  tool: { name: "request_handover", input },
});

test("waits for the human, then goes on with their word", async () => {
  const { threadId, script } = await setUp([
    handover({
      reason: "Connecte-toi à ton compte Free, je n’ai pas les identifiants.",
      url: "https://free.fr/login",
    }),
    { text: "Merci, je reprends." },
  ]);
  await post(threadId, "Récupère ma facture Free.");
  await server.runs.idle();
  const waiting = await state(threadId);
  expect(waiting.runs.at(-1)?.status).toBe("waiting");
  expect(waiting.messages.at(-1)?.card).toEqual({
    kind: "handover",
    reason: "Connecte-toi à ton compte Free, je n’ai pas les identifiants.",
    url: "https://free.fr/login",
  });
  await post(threadId, "C’est fait, je suis connecté.");
  await server.runs.idle();
  expect(script().prompts[1]).toContain("C’est fait, je suis connecté.");
  const after = await state(threadId);
  expect(after.messages.at(-1)?.bodyMd).toBe("Merci, je reprends.");
});

test("a button answers the agent without writing in the human's name", async () => {
  const { threadId, script } = await setUp([
    handover({ reason: "Passe le captcha." }),
    { text: "Merci, je reprends." },
  ]);
  await post(threadId, "Cherche des photos de chats.");
  await server.runs.idle();
  const answer = () =>
    server.browser.post(`/api/threads/${threadId}/handover`, {
      outcome: "done",
    });
  expect((await answer()).status).toBe(200);
  await server.runs.idle();
  expect(script().prompts[1]).toContain("c’est fait : tu peux reprendre");
  const after = await state(threadId);
  expect(after.messages.map((entry) => entry.bodyMd)).toEqual([
    "Salut.",
    "Cherche des photos de chats.",
    "Il me faut ton aide.\n\nPasse le captcha.",
    "Merci, je reprends.",
  ]);
  expect(after.messages[2]?.card).toMatchObject({ dismissed: true });
  // Answered once: a second click has nothing left to answer.
  expect((await answer()).ok).toBe(false);
});

test("a malformed handover is told so and does not wait", async () => {
  const { threadId, script } = await setUp([
    handover({ url: "pas une adresse" }),
    { text: "Je réessaie autrement." },
  ]);
  await post(threadId, "Connecte-toi.");
  await server.runs.idle();
  const after = await state(threadId);
  expect(after.runs.at(-1)?.status).toBe("done");
  expect(script().prompts[1]).toContain(
    "Invalid input for tool request_handover",
  );
});
