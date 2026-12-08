import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { useMe } from "../onboarding/queries.ts";
import { errorText } from "./errors.ts";
import { useSetCodeMode, useWorkspaceFeatures } from "./features-queries.ts";
import { Section } from "./section.tsx";

/** What this workspace uses beyond the chat: each part is off until it is wanted (D-184). */
export function FeaturesPage() {
  const { t } = useTranslation("settings");
  const workspaceId = useMe().data?.workspaces[0]?.id ?? "";
  const features = useWorkspaceFeatures(workspaceId);
  const setCode = useSetCodeMode(workspaceId);
  const on = features.data?.code === true;
  return (
    <Section title={t("features.title")}>
      <div className="card flex flex-col gap-2 p-1.5">
        <label className="row min-h-14 cursor-pointer">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{t("features.code.title")}</span>
            <span className="t3 text-sm">{t("features.code.hint")}</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="peer sr-only"
            aria-checked={on}
            checked={on}
            disabled={features.data === undefined || setCode.isPending}
            onChange={() => setCode.mutate(!on)}
          />
          <span
            aria-hidden="true"
            className={cn(
              "switch peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-disabled:opacity-50",
              on && "on",
            )}
          />
        </label>
        {on ? (
          <p className="t3 px-2.5 pb-2 text-sm">{t("features.code.offNote")}</p>
        ) : null}
        {setCode.isError ? (
          <p role="alert" className="px-2.5 pb-2 text-sm text-danger">
            {errorText(setCode.error)}
          </p>
        ) : null}
      </div>
    </Section>
  );
}
