import { computerToolNames } from "@chagent/shared";
import { z } from "zod";
import type { ComputerAccess } from "../computers/access.ts";
import type { AgentAction } from "../permissions/authorize.ts";

export type ComputerToolName = (typeof computerToolNames)[number];

const path = z
  .string()
  .min(1)
  .max(4096)
  .describe("Chemin dans ton ordinateur ; relatif à ton dossier personnel");

/** Inputs, as the model sees them. Written without the AI SDK: MCP reuses them. */
export const computerToolInputs = {
  bash: z.object({
    command: z.string().min(1).max(20_000),
    cwd: path.optional(),
    timeoutSeconds: z.number().int().min(1).max(600).optional(),
  }),
  read_file: z.object({ path }),
  write_file: z.object({ path, content: z.string().max(1_000_000) }),
} satisfies Record<ComputerToolName, z.ZodType>;

export const computerToolDescriptions: Record<ComputerToolName, string> = {
  bash: "Lance une commande bash sur ton ordinateur (Debian, internet ouvert). Rend la sortie et le code de retour.",
  read_file: "Lit un fichier texte de ton ordinateur (1 Mo au plus).",
  write_file:
    "Écrit un fichier texte sur ton ordinateur, en créant ses dossiers ; remplace le fichier s’il existe.",
};

export const computerToolActions: Record<ComputerToolName, AgentAction> = {
  bash: "computer.exec",
  read_file: "computer.read",
  write_file: "computer.write",
};

export function isComputerTool(name: string): name is ComputerToolName {
  return computerToolNames.some((known) => known === name);
}

/** The line shown in the conversation. */
export function summarize(name: ComputerToolName, input: unknown): string {
  const parsed = computerToolInputs[name].safeParse(input);
  if (!parsed.success) return name;
  const data: { command?: string; path?: string } = parsed.data;
  return data.command ?? data.path ?? name;
}

export type ToolOutcome = {
  /** What goes back to the model. */
  forModel: string;
  /** What a human sees when the line is unfolded. */
  display: string;
  exitCode: number | null;
  failed: boolean;
};

const shown = 8000;
const cut = (text: string) =>
  text.length > shown ? `${text.slice(0, shown)}\n… (coupé)` : text;

async function runBash(
  access: ComputerAccess,
  agentId: string,
  input: z.infer<(typeof computerToolInputs)["bash"]>,
): Promise<ToolOutcome> {
  const result = await access.exec(agentId, {
    command: input.command,
    cwd: input.cwd,
    timeoutMs: (input.timeoutSeconds ?? 120) * 1000,
  });
  const output = [result.stdout, result.stderr].filter(Boolean).join("\n");
  const notes = [
    result.truncated ? "(sortie coupée)" : "",
    result.timedOut ? "(arrêtée : délai dépassé)" : "",
  ].filter(Boolean);
  const forModel = [
    `code de retour ${result.exitCode}`,
    ...notes,
    result.stdout && `stdout:\n${result.stdout}`,
    result.stderr && `stderr:\n${result.stderr}`,
  ]
    .filter(Boolean)
    .join("\n");
  return {
    forModel,
    display: cut([output, ...notes].filter(Boolean).join("\n")),
    exitCode: result.exitCode,
    failed: result.exitCode !== 0,
  };
}

/** Runs an allowed call. Throws when the computer cannot be reached. */
export async function runComputerTool(
  access: ComputerAccess,
  agentId: string,
  call: { toolName: ComputerToolName; input: unknown },
): Promise<ToolOutcome> {
  if (call.toolName === "bash") {
    const input = computerToolInputs.bash.parse(call.input);
    return runBash(access, agentId, input);
  }
  if (call.toolName === "read_file") {
    const input = computerToolInputs.read_file.parse(call.input);
    const read = await access.readFile(agentId, {
      path: input.path,
      maxBytes: 1_000_000,
    });
    const note = read.truncated ? "\n… (fichier coupé à 1 Mo)" : "";
    return {
      forModel: `${read.content}${note}`,
      display: cut(read.content),
      exitCode: null,
      failed: false,
    };
  }
  const input = computerToolInputs.write_file.parse(call.input);
  const written = await access.writeFile(agentId, input);
  const forModel = `${written.bytes} octets écrits dans ${input.path}`;
  return { forModel, display: forModel, exitCode: null, failed: false };
}
