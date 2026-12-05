import { delegateToolName, isMcpToolName } from "@chagent/shared";
import { isComputerTool } from "../runs/computer-inputs.ts";

/**
 * Calls of ours that change something beyond the conversation: what the guard
 * checks once outside content has entered the run (D-094). Computer, MCP and
 * delegation calls are judged by their action instead (`runs/actions.ts`).
 */
const importantLookups: readonly string[] = [
  "message_agent",
  "move_workflow_output",
  "create_agent",
  "update_agent",
  "retire_agent",
  "remember",
  "update_memory",
  "forget_memory",
  "write_note",
  "delete_note",
];

export function isImportantLookup(name: string): boolean {
  return importantLookups.includes(name);
}

/**
 * Calls whose result brings text the agent did not write and no human of the
 * workspace said: a page, a command's output, a server's answer, another
 * agent's reply, a note anyone may have written.
 */
export function readsOutside(name: string): boolean {
  return (
    isComputerTool(name) ||
    isMcpToolName(name) ||
    name === delegateToolName ||
    ["message_agent", "read_note", "search_library"].includes(name)
  );
}
