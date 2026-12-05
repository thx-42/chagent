import { z } from "zod";
import { handleSchema } from "./agent.ts";
import { mcpServerNameSchema } from "./mcp.ts";

/** A node's id, also its name in `{{ id.field }}` references. */
export const workflowNodeIdSchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{0,31}$/, "lowercase letters, digits and _");

/** Free text where `{{ node.field }}` references are replaced at run time. */
const template = (max: number) => z.string().max(max);

const positionSchema = z.strictObject({
  x: z.number().finite(),
  y: z.number().finite(),
});

const base = {
  id: workflowNodeIdSchema,
  /** Shown on the node instead of its kind's name. */
  label: z.string().trim().max(80).optional(),
  /** Computed when absent (an agent's draft). */
  position: positionSchema.optional(),
};

const node = <T extends string, C extends z.ZodType>(type: T, config: C) =>
  z.strictObject({ ...base, type: z.literal(type), config });

const sensorId = z.string().min(1).max(100);

export const scheduleTriggerSchema = node(
  "schedule",
  z.strictObject({
    /** Five-field cron, in the workspace's time zone. */
    cron: z.string().trim().min(9).max(120),
  }),
);
export const mailTriggerSchema = node(
  "mail",
  z.strictObject({ sensor: sensorId }),
);
export const webhookTriggerSchema = node(
  "webhook",
  z.strictObject({ sensor: sensorId }),
);
export const calendarTriggerSchema = node(
  "calendar",
  z.strictObject({
    sensor: sensorId,
    /** Fires this long before an event starts; 0 at its start. */
    minutesBefore: z.int().min(0).max(10_080).default(0),
  }),
);
export const manualTriggerSchema = node("manual", z.strictObject({}));

/** The computer a script or a read runs in: the one of this agent. */
const computerOf = handleSchema;

export const bashNodeSchema = node(
  "bash",
  z.strictObject({
    computer: computerOf,
    script: template(20_000).min(1),
    timeoutSeconds: z.int().min(1).max(600).default(60),
  }),
);
export const httpNodeSchema = node(
  "http",
  z.strictObject({
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
    /** May hold references; secrets go in headers as `{{vault:name}}`. */
    url: template(2000).min(1),
    headers: z.record(z.string().max(128), template(4000)).default({}),
    body: template(100_000).optional(),
  }),
);
export const mcpNodeSchema = node(
  "mcp",
  z.strictObject({
    server: mcpServerNameSchema,
    tool: z.string().min(1).max(128),
    arguments: z.record(z.string().max(128), template(20_000)).default({}),
  }),
);
export const readFileNodeSchema = node(
  "read_file",
  z.strictObject({ computer: computerOf, path: template(1000).min(1) }),
);

export const ifNodeSchema = node(
  "if",
  z.discriminatedUnion("mode", [
    z.strictObject({
      mode: z.literal("rule"),
      value: template(2000),
      operator: z.enum(["equals", "contains", "matches", "gt", "lt"]),
      expected: z.string().max(2000),
    }),
    /** A yes/no question asked to an agent's model, without tools. */
    z.strictObject({
      mode: z.literal("model"),
      agent: handleSchema,
      question: template(2000),
    }),
  ]),
);
export const waitNodeSchema = node(
  "wait",
  z.union([
    z.strictObject({ minutes: z.int().min(1).max(10_080) }),
    z.strictObject({ until: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) }),
  ]),
);

export const agentNodeSchema = node(
  "agent",
  z.strictObject({
    agent: handleSchema,
    input: template(20_000),
    instructions: template(20_000),
    /** It may answer that there is nothing to say: the branch then stops. */
    maySkip: z.boolean().default(true),
    /** With the tools of its file, under its permissions. */
    withTools: z.boolean().default(true),
  }),
);
export const quarantineNodeSchema = node(
  "quarantine",
  z.strictObject({
    /** Whose model reads the content, without any tool. */
    agent: handleSchema,
    /** Fields to extract, besides the title and the summary: their names. */
    fields: z
      .array(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, "snake_case names"))
      .max(20)
      .default([]),
  }),
);

/** Where a message goes: a private conversation with a human, or a room. */
export const workflowDestinationSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("dm"), human: handleSchema }),
  z.strictObject({ kind: z.literal("room"), roomId: z.string().min(1) }),
]);

export const messageNodeSchema = node(
  "message",
  z.strictObject({
    /** Who writes: the message comes from this agent. */
    agent: handleSchema,
    destination: workflowDestinationSchema,
    text: template(20_000).min(1),
    /** Set when an agent moved the destination on a human's word. */
    moved: z
      .strictObject({ by: handleSchema, at: z.iso.datetime() })
      .optional(),
  }),
);
export const notifyNodeSchema = node(
  "notify",
  z.strictObject({
    human: handleSchema,
    title: template(120).min(1),
    body: template(1000),
  }),
);
export const calendarEventNodeSchema = node(
  "calendar_event",
  z.strictObject({
    sensor: sensorId,
    title: template(200).min(1),
    /** An ISO date-time once references are replaced. */
    start: template(200).min(1),
    durationMinutes: z.int().min(1).max(10_080).default(60),
  }),
);

export const workflowNodeSchema = z.discriminatedUnion("type", [
  scheduleTriggerSchema,
  mailTriggerSchema,
  webhookTriggerSchema,
  calendarTriggerSchema,
  manualTriggerSchema,
  bashNodeSchema,
  httpNodeSchema,
  mcpNodeSchema,
  readFileNodeSchema,
  ifNodeSchema,
  waitNodeSchema,
  agentNodeSchema,
  quarantineNodeSchema,
  messageNodeSchema,
  notifyNodeSchema,
  calendarEventNodeSchema,
]);

export type WorkflowNode = z.infer<typeof workflowNodeSchema>;
export type WorkflowNodeType = WorkflowNode["type"];
export type WorkflowDestination = z.infer<typeof workflowDestinationSchema>;

export const triggerTypes = [
  "schedule",
  "mail",
  "webhook",
  "calendar",
  "manual",
] as const satisfies readonly WorkflowNodeType[];

/** Triggers whose content comes from outside: only a quarantine may read it. */
export const externalTriggerTypes = [
  "mail",
  "webhook",
  "calendar",
] as const satisfies readonly WorkflowNodeType[];

export { positionSchema as workflowPositionSchema };
