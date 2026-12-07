import { z } from "zod";

/**
 * One thing in the agenda: from your calendar (`event`), planned (a routine, a
 * visit, a reminder, an event written here) or done (a run).
 */
export const agendaItemSchema = z.object({
  kind: z.enum(["routine", "heartbeat", "reminder", "run", "event", "planned"]),
  title: z.string(),
  start: z.iso.datetime(),
  end: z.iso.datetime().nullable(),
  /** The workflow, agent member or thread it is about, for a link. */
  ref: z.string().nullable(),
  /** A run's outcome. */
  status: z.string().nullable(),
  /** Repeats folded into this one, from `start` to `end` (D-134); 1 for a single item. */
  count: z.int().positive().default(1),
});

export const agendaSchema = z.object({ items: z.array(agendaItemSchema) });

export const agendaQuerySchema = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
});

export type AgendaItem = z.infer<typeof agendaItemSchema>;

export const eventRepeatSchema = z.enum([
  "none",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
]);

const eventFields = {
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(4000),
  start: z.iso.datetime(),
  end: z.iso.datetime(),
  repeat: eventRepeatSchema,
  /** The agent member the description is asked of when the event starts. */
  agentMemberId: z.string().min(1),
};

const endsAfterStart = (event: { start: string; end: string }) =>
  Date.parse(event.end) > Date.parse(event.start);

/** An event a human writes in the agenda. */
export const eventInputSchema = z
  .strictObject(eventFields)
  .refine(endsAfterStart, { path: ["end"] });

export const plannedEventSchema = z.object({
  ...eventFields,
  id: z.string(),
  /** Only its author may change it: the agent is asked in their name. */
  mine: z.boolean(),
});

export const plannedEventsSchema = z.object({
  events: z.array(plannedEventSchema),
});

export type EventRepeat = z.infer<typeof eventRepeatSchema>;
export type EventInput = z.infer<typeof eventInputSchema>;
export type PlannedEvent = z.infer<typeof plannedEventSchema>;
