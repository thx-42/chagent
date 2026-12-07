import { useTranslation } from "react-i18next";
import type { InsertKind, Tool } from "./board-node.tsx";
import { childCount } from "./design-layers.ts";
import { useDesign } from "./design-queries.ts";
import type { DesignEditor } from "./use-design-editor.ts";
import { useDesignOps } from "./use-design-ops.ts";

const names = { text: "text", rect: "rectangle", frame: "frame" } as const;

/**
 * What the panels read and change beyond looks: the design's layers, tokens
 * and settings, and the insert tools (text, rectangle, frame), which add
 * their element inside the picked one, or at the end of the body.
 */
export function useDesignTools({
  artifactId,
  shown,
  editVersion,
  member,
  editor,
  onTool,
  onVersion,
}: {
  artifactId: string;
  shown: number | undefined;
  editVersion: number | undefined;
  member: boolean;
  editor: DesignEditor;
  onTool: (tool: Tool) => void;
  onVersion: (version: number) => void;
}) {
  const { t } = useTranslation("artifacts");
  const design = useDesign(artifactId, shown, member);
  const ops = useDesignOps(artifactId, editVersion, onVersion);
  const insert = (board: string, kind: InsertKind) => {
    const picked = editor.picked?.board === board ? editor.picked : undefined;
    const parent = picked?.id ?? -1;
    const layers = design.data?.layers[board] ?? [];
    const name = t(`design.${names[kind]}`);
    onTool("select");
    editor.setPicked(undefined);
    void ops.structure(board, {
      op: "insert",
      kind,
      parent,
      index: childCount(layers, parent),
      name,
      ...(kind === "text" ? { text: name } : {}),
    });
  };
  return { design: design.data, ops, insert };
}
