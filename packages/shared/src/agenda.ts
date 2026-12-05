import { z } from "zod";

/** One thing in the agenda: planned (a routine, a visit, a reminder) or done (a run). */
export const agendaItemSchema = z.object({
  kind: z.enum(["routine", "heartbeat", "reminder", "run", "event"]),
  title: z.string(),
  start: z.iso.datetime(),
  end: z.iso.datetime().nullable(),
  /** The workflow, agent member or thread it is about, for a link. */
  ref: z.string().nullable(),
  /** A run's outcome. */
  status: z.string().nullable(),
});

export const agendaSchema = z.object({ items: z.array(agendaItemSchema) });

export const agendaQuerySchema = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
});

export type AgendaItem = z.infer<typeof agendaItemSchema>;
