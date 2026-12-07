import { agentAppearanceSchema, type Message } from "@chagent/shared";
import { expect, test } from "vitest";
import { givenAnswers, previewAppearance } from "./preview.ts";

function message(
  id: string,
  authorMemberId: string,
  bodyMd: string,
  card: Message["card"] = null,
): Message {
  return {
    id,
    authorMemberId,
    bodyMd,
    card,
    mentions: { members: [], files: [], artifacts: [], cards: [], skills: [] },
    runId: null,
    createdAt: "",
  };
}

const thread = [
  message("1", "bot", "", {
    kind: "choices",
    question: "Quel pelage ?",
    options: ["Bleu", "Roux"],
    multiple: false,
    appearance: { hue: 240 },
  }),
  message("2", "me", "Bleu"),
  message("3", "bot", "", {
    kind: "choices",
    question: "Un accessoire ?",
    options: ["Couronne"],
    multiple: true,
    appearance: { head: "crown" },
  }),
];

test("builds the cat up from the successive cards", () => {
  const start = agentAppearanceSchema.parse({ hue: 10, pattern: "spots" });
  expect(previewAppearance(start, thread)).toMatchObject({
    hue: 240,
    head: "crown",
    pattern: "spots",
  });
});

test("lists only the questions that were answered", () => {
  expect(givenAnswers(thread)).toEqual([
    { question: "Quel pelage ?", answer: "Bleu" },
  ]);
});
