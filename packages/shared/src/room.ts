import { z } from "zod";
import { lineSchema } from "./text.ts";

/** A room's or a category's own name; its identifier is a UUID, never the name. */
export const roomNameSchema = lineSchema(1, 64);

export const createRoomSchema = z.strictObject({
  name: roomNameSchema,
  categoryId: z.string().nullable(),
  /** The agent that answers when a message names nobody. */
  principalAgentMemberId: z.string(),
});

export const createdRoomSchema = z.object({
  id: z.string(),
  threadId: z.string(),
});

export const renameSchema = z.strictObject({ name: roomNameSchema });

export const editRoomSchema = z.strictObject({
  name: roomNameSchema,
  /** Shown under the room's name; unchanged when absent. */
  description: lineSchema(0, 300).optional(),
});

/** Into a category (or none), before a sibling, or last. */
export const moveRoomSchema = z.strictObject({
  categoryId: z.string().nullable(),
  beforeId: z.string().nullable(),
});

export const moveRoomCategorySchema = z.strictObject({
  beforeId: z.string().nullable(),
});

export type CreateRoom = z.infer<typeof createRoomSchema>;
export type CreatedRoom = z.infer<typeof createdRoomSchema>;
export type EditRoom = z.infer<typeof editRoomSchema>;
export type MoveRoom = z.infer<typeof moveRoomSchema>;
