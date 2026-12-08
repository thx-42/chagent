import { useTranslation } from "react-i18next";
import { errorText } from "../../settings/errors.ts";
import { Button } from "../../ui/button.tsx";
import { useStartProject } from "../queries.ts";

type Ids = { workspaceId: string; projectId: string };

/** In place of the files and editor while the project is off. */
export function Stopped({ workspaceId, projectId }: Ids) {
  const { t } = useTranslation("projects");
  const start = useStartProject(workspaceId);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      <p className="t3 text-sm">{t("ide.stopped")}</p>
      <Button
        variant="accent"
        disabled={start.isPending}
        onClick={() => start.mutate(projectId)}
      >
        {t("power.start")}
      </Button>
      {start.isError ? (
        <p role="alert" className="max-w-md text-center text-sm text-danger">
          {errorText(start.error)}
        </p>
      ) : null}
    </div>
  );
}
