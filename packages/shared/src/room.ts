import { z } from "zod";

/** A room's or a category's own name; its identifier is a UUID, never the name. */
export const roomNameSchema = z.string().trim().min(1).max(64);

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
export type MoveRoom = z.infer<typeof moveRoomSchema>;
