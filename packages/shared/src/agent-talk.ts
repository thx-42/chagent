import { z } from "zod";

/** A private conversation between two agents, as a human reads it (D-082). */
export const agentTalkSchema = z.object({
  threadId: z.string(),
  agents: z.array(z.object({ memberId: z.string(), handle: z.string() })),
  lastMessage: z
    .object({ bodyMd: z.string(), createdAt: z.string() })
    .nullable(),
  /** Agents' messages in a row since a human last wrote. */
  exchanges: z.int(),
  maxExchanges: z.int(),
});

export const agentTalksSchema = z.object({ talks: z.array(agentTalkSchema) });

export type AgentTalk = z.infer<typeof agentTalkSchema>;
