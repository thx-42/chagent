import type { ArtifactFile } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { download, fileStem, zipDesign } from "./code-export.ts";
import { pngName, type Scale } from "./png-export.ts";

/** Draws a board as a PNG, in its own frame. */
export type DrawPng = (
  board: string,
  scale: Scale,
) => Promise<Uint8Array<ArrayBuffer>>;

/**
 * Takes the design out: the board at hand as PNG (1× or 2×) or HTML, or
 * every file in a zip, with each board's PNG if asked.
 */
export function ExportMenu({
  title,
  file,
  source,
  files,
  boards,
  png,
}: {
  title: string;
  file: string | undefined;
  source: string | undefined;
  files: ArtifactFile[];
  boards: string[];
  png: DrawPng;
}) {
  const { t } = useTranslation("artifacts");
  const [failed, setFailed] = useState<string | undefined>(undefined);
  const stem = fileStem(title);
  const run = (work: () => Promise<void>) => {
    setFailed(undefined);
    work().catch((error: unknown) =>
      setFailed(error instanceof Error ? error.message : String(error)),
    );
  };
  const boardPng = (scale: Scale) =>
    run(async () => {
      if (file === undefined) return;
      const bytes = await png(file, scale);
      download(`${stem}-${pngName(file, scale)}`, bytes, "image/png");
    });
  const allWithPng = () =>
    run(async () => {
      const images = [];
      for (const board of boards) {
        images.push({
          path: `png/${pngName(board, 2)}`,
          bytes: await png(board, 2),
        });
      }
      download(`${stem}.zip`, zipDesign(files, images), "application/zip");
    });
  return (
    <>
      {failed ? (
        <small role="alert" className="text-xs text-danger">
          {failed}
        </small>
      ) : null}
      <ButtonMenu
        label={t("design.codePanel.export")}
        className="btn btn-sm"
        entries={[
          {
            label: t("design.codePanel.exportPng", { scale: 1 }),
            disabled: file === undefined,
            onSelect: () => boardPng(1),
          },
          {
            label: t("design.codePanel.exportPng", { scale: 2 }),
            disabled: file === undefined,
            onSelect: () => boardPng(2),
          },
          {
            label: t("design.codePanel.exportBoard"),
            disabled: source === undefined,
            onSelect: () =>
              download(file ?? "index.html", source ?? "", "text/html"),
          },
          {
            label: t("design.codePanel.exportAll"),
            onSelect: () =>
              download(`${stem}.zip`, zipDesign(files), "application/zip"),
          },
          {
            label: t("design.codePanel.exportAllPng"),
            onSelect: allWithPng,
          },
        ]}
      >
        {t("design.codePanel.export")}
      </ButtonMenu>
    </>
  );
}
