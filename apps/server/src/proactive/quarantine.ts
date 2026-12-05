import { randomBytes } from "node:crypto";
import type { Locale } from "@chagent/shared";
import { z } from "zod";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";

/** Outside content longer than this is cut before any model reads it. */
export const maxExternalChars = 100_000;

export type QuarantineRequest = {
  /** The raw outside content: a mail, a webhook body, a calendar event. */
  content: string;
  /** Fields to extract, named as a human wrote them ("arrival date"). */
  fields: string[];
  /** A yes/no question about the content (an `if` node in model mode). */
  question?: string | undefined;
  locale: Locale;
};

/** All an agent ever learns of outside content. */
export type QuarantineReading = {
  title: string;
  summary: string;
  answer: boolean | null;
  fields: Record<string, string>;
};

const limits = { title: 80, summary: 4000, field: 1000 };

/**
 * The JSON the model must return. Fields are keyed `f0`, `f1`… and described
 * by their name, so that any name a human typed makes a valid key.
 */
export function readingSchema(request: QuarantineRequest) {
  const say = (key: Parameters<typeof translate>[1], name?: string) =>
    translate(request.locale, key, name === undefined ? {} : { name });
  const fields = Object.fromEntries(
    request.fields.map((name, index) => [
      `f${index}`,
      z.string().describe(say("runs:model.quarantine.field", name)),
    ]),
  );
  return z.strictObject({
    title: z.string().describe(say("runs:model.quarantine.title")),
    summary: z.string().describe(say("runs:model.quarantine.summary")),
    answer: z
      .boolean()
      .nullable()
      .describe(say("runs:model.quarantine.answer")),
    fields: z.strictObject(fields),
  });
}

/**
 * Instructions and the one message the model reads. The content sits between
 * tags carrying a random nonce, which the content cannot know in advance.
 */
export function quarantinePrompt(request: QuarantineRequest): {
  instructions: string;
  message: string;
} {
  const nonce = randomBytes(8).toString("hex");
  const tag = `external-content-${nonce}`;
  const question = request.question?.trim();
  const ask = question
    ? translate(request.locale, "runs:model.quarantine.question", { question })
    : translate(request.locale, "runs:model.quarantine.noQuestion");
  return {
    instructions: `${translate(request.locale, "runs:model.quarantine.instructions", { nonce })}\n\n${ask}`,
    message: `<${tag}>\n${request.content.slice(0, maxExternalChars)}\n</${tag}>`,
  };
}

const cut = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/** Checks what the model returned and gives the fields their names back. */
export function toReading(
  request: QuarantineRequest,
  raw: unknown,
): QuarantineReading {
  const parsed = readingSchema(request).safeParse(raw);
  if (!parsed.success) {
    throw new AppError("QUARANTINE_FAILED", "runs:errors.quarantineFailed", {
      cause: parsed.error,
    });
  }
  const { title, summary, answer, fields } = parsed.data;
  return {
    title: cut(title.trim(), limits.title),
    summary: cut(summary.trim(), limits.summary),
    answer: request.question?.trim() ? answer : null,
    fields: Object.fromEntries(
      request.fields.map((name, index) => [
        name,
        cut((fields[`f${index}`] ?? "").trim(), limits.field),
      ]),
    ),
  };
}
