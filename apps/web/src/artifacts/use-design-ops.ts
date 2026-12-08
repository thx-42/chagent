import { designTokenSchema, z } from "@chagent/shared";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api.ts";
import { type Layer, layerSchema } from "./design-queries.ts";
import type { Drawing } from "./pencil-path.ts";

export type StructureOp =
  | { op: "remove" | "duplicate"; id: number }
  | { op: "move"; id: number; parent: number; index: number }
  | { op: "hide"; id: number; hidden: boolean }
  | { op: "rename"; id: number; name: string }
  | {
      op: "insert";
      kind: "text" | "rect" | "frame" | "drawing";
      parent: number;
      index: number;
      name: string;
      text?: string;
      drawing?: Drawing;
    };

const versioned = z.object({ version: z.number().int().positive() });
const structureResult = z.object({
  artifact: versioned,
  layers: z.array(layerSchema),
});
const tokenResult = z.object({
  artifact: versioned,
  tokens: z.array(designTokenSchema),
});

const structureBody = (board: string, op: StructureOp | StructureOp[]) =>
  Array.isArray(op) ? { board, structures: op } : { board, structure: op };

function refreshDesign(client: QueryClient, artifactId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ["artifact", artifactId] }),
    client.invalidateQueries({ queryKey: ["artifact-design", artifactId] }),
  ]);
}

/**
 * The structure, token and setting changes of a design. Each is a version
 * and the next must start from it: they run one after the other, each with
 * the version the last one returned (D-135).
 */
export function useDesignOps(
  artifactId: string,
  version: number | undefined,
  onVersion: (version: number) => void,
) {
  const client = useQueryClient();
  const latest = useRef(version);
  const told = useRef(onVersion);
  told.current = onVersion;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [error, setError] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (version !== undefined && version > (latest.current ?? 0)) {
      latest.current = version;
    }
  }, [version]);

  const run = useCallback(
    <T extends { artifact: { version: number } }>(
      body: object,
      schema: z.ZodType<T>,
    ): Promise<T | undefined> => {
      const step = queue.current.then(async () => {
        if (latest.current === undefined) return undefined;
        const result = await api(
          `/api/artifacts/${encodeURIComponent(artifactId)}/edits`,
          schema,
          { body: { version: latest.current, ...body } },
        );
        latest.current = result.artifact.version;
        told.current(result.artifact.version);
        return result;
      });
      queue.current = step.catch(() => undefined);
      return step.then(
        async (result) => {
          setError(undefined);
          await refreshDesign(client, artifactId);
          return result;
        },
        async (failure: unknown) => {
          setError(
            failure instanceof Error ? failure.message : String(failure),
          );
          await refreshDesign(client, artifactId);
          return undefined;
        },
      );
    },
    [artifactId, client],
  );

  /** One change, or several at once (a multiple selection): one version. */
  const structure = useCallback(
    async (
      board: string,
      op: StructureOp | StructureOp[],
    ): Promise<Layer[] | undefined> =>
      (await run(structureBody(board, op), structureResult))?.layers,
    [run],
  );
  const token = useCallback(
    (name: string, value: string) =>
      run({ token: { name, value } }, tokenResult),
    [run],
  );
  const tweak = useCallback(
    (name: string, value: string) =>
      run({ tweak: { name, value } }, tokenResult),
    [run],
  );
  return { structure, token, tweak, error };
}
export type DesignOps = ReturnType<typeof useDesignOps>;
