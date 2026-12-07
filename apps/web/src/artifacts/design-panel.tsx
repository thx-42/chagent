import type { Canvas } from "@chagent/shared";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import type { DesignComment } from "./design-queries.ts";
import { DesignSide } from "./design-side.tsx";
import { PropertiesPanel } from "./properties-panel.tsx";
import type { Previewable } from "./queries.ts";
import type { DesignChange, DesignEditor } from "./use-design-editor.ts";

const tabs = ["properties", "settings", "code"] as const;
type PanelTab = (typeof tabs)[number];

function Empty() {
  const { t } = useTranslation("artifacts");
  return <p className="t3 p-4 text-[13px]">{t("design.empty")}</p>;
}

/** What is picked, to change by hand; or the boards and comments. */
function Properties({
  view,
  canvas,
  comments,
  editor,
  titleOf,
  save,
}: {
  view: Previewable;
  canvas: Canvas;
  comments: DesignComment[];
  editor: DesignEditor;
  titleOf: (file: string) => string;
  save: (change: DesignChange) => void;
}): ReactNode {
  const { t } = useTranslation("artifacts");
  if (editor.picked) {
    return (
      <PropertiesPanel
        artifactId={view.artifact.id}
        editor={editor}
        titleOf={titleOf}
        save={save}
      />
    );
  }
  return (
    <>
      <p className="t3 px-3 pt-3 text-[13px]">{t("design.nothingSelected")}</p>
      <DesignSide canvas={canvas} comments={comments} titleOf={titleOf} />
    </>
  );
}

/** The right panel: properties, settings and code, as tabs. */
export function DesignPanel(props: {
  view: Previewable;
  canvas: Canvas;
  comments: DesignComment[];
  editor: DesignEditor;
  titleOf: (file: string) => string;
  save: (change: DesignChange) => void;
}) {
  const { t } = useTranslation("artifacts");
  const [tab, setTab] = useState<PanelTab>("properties");
  const pickedId = props.editor.picked?.id;
  useEffect(() => {
    if (pickedId !== undefined) setTab("properties");
  }, [pickedId]);
  return (
    <div className="flex w-64 flex-none flex-col overflow-hidden border-l border-line bg-panel lg:w-[300px]">
      <div className="flex-none p-2 px-3">
        <div className="seg flex w-full">
          {tabs.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
              className={cn("flex-1 justify-center", tab === name && "on")}
            >
              {t(`design.tab.${name}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {tab === "properties" ? <Properties {...props} /> : <Empty />}
      </div>
    </div>
  );
}
