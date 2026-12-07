import { z } from "@chagent/shared";

/** What a board says to the editor around it (D-126). */
export const boardMessageSchema = z.discriminatedUnion("kind", [
  z.object({
    chagent: z.literal("design"),
    kind: z.literal("picked"),
    id: z.number().int().min(0).nullable(),
    tag: z.string().max(40).optional(),
    group: z.string().max(120).nullable().optional(),
    text: z.string().max(2000).nullable().optional(),
    look: z.record(z.string(), z.string().max(200)).optional(),
  }),
  z.object({
    chagent: z.literal("design"),
    kind: z.literal("text"),
    id: z.number().int().min(0).nullable(),
    text: z.string().max(2000).optional(),
  }),
  z.object({
    chagent: z.literal("design"),
    kind: z.literal("styles"),
    counts: z.record(z.string(), z.number().int().min(0)),
  }),
]);
export type BoardMessage = z.infer<typeof boardMessageSchema>;

/** An element a human picked on a board. */
export type Picked = {
  board: string;
  id: number;
  tag: string;
  group: string | null;
  text: string | null;
  look: Record<string, string>;
};

/** What the editor says to a board: where the pointer is, what to show. */
export type ToBoard =
  | { kind: "hoverAt"; x: number | null; y: number | null }
  | { kind: "pickAt" | "editAt"; x: number; y: number }
  | { kind: "pickId"; id: number }
  | { kind: "select"; id: number | null; group: string | null }
  | { kind: "style"; id: number; property: string; value: string };

export function tellBoard(frame: Window | undefined, message: ToBoard) {
  frame?.postMessage({ chagent: "design", ...message }, "*");
}
