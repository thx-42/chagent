import type { ArtifactFile } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { download, fileStem, zipDesign } from "./code-export.ts";

/** Takes the design out as HTML: the board at hand, or every file in a zip. */
export function ExportMenu({
  title,
  file,
  source,
  files,
}: {
  title: string;
  file: string | undefined;
  source: string | undefined;
  files: ArtifactFile[];
}) {
  const { t } = useTranslation("artifacts");
  return (
    <ButtonMenu
      label={t("design.codePanel.export")}
      className="btn btn-sm"
      entries={[
        {
          label: t("design.codePanel.exportBoard"),
          disabled: source === undefined,
          onSelect: () =>
            download(file ?? "index.html", source ?? "", "text/html"),
        },
        {
          label: t("design.codePanel.exportAll"),
          onSelect: () =>
            download(
              `${fileStem(title)}.zip`,
              zipDesign(files),
              "application/zip",
            ),
        },
      ]}
    >
      {t("design.codePanel.export")}
    </ButtonMenu>
  );
}
