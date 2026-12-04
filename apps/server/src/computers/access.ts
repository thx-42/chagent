import type { SpawnerResult } from "@chagent/shared";

/** What the agent loop may do on an agent's computer, started on demand. */
export type ComputerAccess = {
  exec(
    agentId: string,
    input: { command: string; cwd?: string | undefined; timeoutMs: number },
  ): Promise<SpawnerResult<"exec">>;
  readFile(
    agentId: string,
    input: { path: string; maxBytes: number },
  ): Promise<SpawnerResult<"file.read">>;
  writeFile(
    agentId: string,
    input: { path: string; content: string },
  ): Promise<SpawnerResult<"file.write">>;
};
