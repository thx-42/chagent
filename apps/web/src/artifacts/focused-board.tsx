import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { ArtifactFrame } from "./artifact-frame.tsx";
import type { Previewable } from "./queries.ts";

/** One board alone, at full size and working: links lead to the others. */
export function Focused({
  view,
  file,
  title,
  signedIn,
  onBack,
}: {
  view: Previewable;
  file: string;
  title: string;
  signedIn: boolean;
  onBack: () => void;
}) {
  const { t } = useTranslation("artifacts");
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-sunken">
      <div className="flex items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <Button variant="secondary" onClick={onBack}>
          {t("design.back")}
        </Button>
        <span className="truncate text-sm font-semibold">{title}</span>
      </div>
      <ArtifactFrame
        src={`${view.contentUrl}${file}`}
        slug={view.artifact.slug}
        title={title}
        signedIn={signedIn}
        className="flex-1"
      />
    </div>
  );
}
