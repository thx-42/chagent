import type { HostInput, Locale } from "@chagent/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/database.ts";
import { thread, workspace } from "../db/schema.ts";
import { perLocale, translate } from "../i18n/i18n.ts";
import type { McpCallResult } from "../mcp/results.ts";
import type { ToolOutcome } from "../runs/tool-outcome.ts";
import type { MacScreen } from "./mac-screen.ts";

/** The Mac's screen, for an agent the person lets in (D-198). */
export const macToolNames = [
  "mac_start",
  "mac_screenshot",
  "mac_click",
  "mac_type",
  "mac_key",
  "mac_scroll",
  "mac_stop",
] as const;

export type MacToolName = (typeof macToolNames)[number];

export function isMacTool(name: string): name is MacToolName {
  return macToolNames.some((known) => known === name);
}

const point = {
  x: z.number().int().min(0),
  y: z.number().int().min(0),
};
const clickInput = z.object({
  ...point,
  button: z.enum(["left", "right"]).optional(),
  double: z.boolean().optional(),
});

function buildSpecs(locale: Locale) {
  const described = {
    mac_start: translate(locale, "runs:mac.tools.mac_start"),
    mac_screenshot: translate(locale, "runs:mac.tools.mac_screenshot"),
    mac_click: translate(locale, "runs:mac.tools.mac_click"),
    mac_type: translate(locale, "runs:mac.tools.mac_type"),
    mac_key: translate(locale, "runs:mac.tools.mac_key"),
    mac_scroll: translate(locale, "runs:mac.tools.mac_scroll"),
    mac_stop: translate(locale, "runs:mac.tools.mac_stop"),
  } satisfies Record<MacToolName, string>;
  const inputs = {
    mac_start: z.object({
      goal: z
        .string()
        .min(1)
        .max(500)
        .describe(translate(locale, "runs:mac.tools.goal")),
    }),
    mac_screenshot: z.object({}),
    mac_click: clickInput,
    mac_type: z.object({ text: z.string().min(1).max(5000) }),
    mac_key: z.object({
      keys: z
        .array(z.string().min(1).max(20))
        .min(1)
        .max(5)
        .describe(translate(locale, "runs:mac.tools.keys")),
    }),
    mac_scroll: z.object({ ...point, dy: z.number().int().min(-50).max(50) }),
    mac_stop: z.object({}),
  } satisfies Record<MacToolName, z.ZodType>;
  return Object.fromEntries(
    macToolNames.map((name) => [
      name,
      { description: described[name], inputSchema: inputs[name] },
    ]),
  );
}

const specsByLocale = perLocale(buildSpecs);

export function macToolSpecs(locale: Locale) {
  return specsByLocale[locale];
}

/** What a call answers: text for the model, and the screenshot if one was taken. */
export type MacOutcome = ToolOutcome & { images: McpCallResult["images"] };

const done = (text: string): MacOutcome => ({
  forModel: text,
  display: text,
  exitCode: null,
  failed: false,
  images: [],
});

function actionOf(name: MacToolName, input: unknown): HostInput {
  switch (name) {
    case "mac_click": {
      const click = clickInput.parse(input);
      return {
        kind: "click",
        x: click.x,
        y: click.y,
        button: click.button ?? "left",
        double: click.double ?? false,
      };
    }
    case "mac_type":
      return {
        kind: "type",
        text: z.object({ text: z.string() }).parse(input).text,
      };
    case "mac_key":
      return {
        kind: "key",
        keys: z.object({ keys: z.array(z.string()) }).parse(input).keys,
      };
    default: {
      const scroll = z.object({ ...point, dy: z.number().int() }).parse(input);
      return { kind: "scroll", ...scroll };
    }
  }
}

type Call = {
  toolName: MacToolName;
  input: unknown;
  agentMemberId: string;
  agentName: string;
  runId: string;
  threadId: string;
  workspaceId: string;
};

async function start(
  deps: { db: Database; mac: MacScreen },
  call: Call,
  locale: Locale,
) {
  const goal = z.object({ goal: z.string().min(1) }).parse(call.input).goal;
  const where = deps.db
    .select({ name: workspace.name })
    .from(workspace)
    .where(eq(workspace.id, call.workspaceId))
    .get();
  const about = deps.db
    .select({ title: thread.title })
    .from(thread)
    .where(eq(thread.id, call.threadId))
    .get();
  const answer = await deps.mac.start(call.agentMemberId, call.runId, {
    agent: call.agentName,
    workspace: where?.name ?? "",
    title: about?.title ?? "",
    goal,
  });
  if (!answer.granted) {
    return { ...done(translate(locale, "runs:mac.refused")), failed: true };
  }
  return done(
    answer.app === null
      ? translate(locale, "runs:mac.grantedScreen")
      : translate(locale, "runs:mac.grantedApp", { app: answer.app }),
  );
}

/** Runs one call of a `mac_*` tool, already allowed by authorize(). */
export async function runMacTool(
  deps: { db: Database; mac: MacScreen },
  call: Call,
  locale: Locale,
): Promise<MacOutcome> {
  switch (call.toolName) {
    case "mac_start":
      return start(deps, call, locale);
    case "mac_stop":
      await deps.mac.stop(call.agentMemberId);
      return done(translate(locale, "runs:mac.stopped"));
    case "mac_screenshot": {
      const shot = await deps.mac.screenshot(call.agentMemberId);
      const size = translate(locale, "runs:mac.shot", {
        width: shot.width,
        height: shot.height,
      });
      return {
        ...done(size),
        images: [{ mimeType: "image/png", data: shot.png }],
      };
    }
    default:
      await deps.mac.act(
        call.agentMemberId,
        actionOf(call.toolName, call.input),
      );
      return done(translate(locale, "runs:mac.acted"));
  }
}
