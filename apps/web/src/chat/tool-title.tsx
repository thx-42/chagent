import { useTranslation } from "react-i18next";
import { ServiceLogo } from "../ui/service-logo.tsx";
import { MentionButton } from "./mentions.tsx";
import type { ToolView } from "./tool-view.ts";

/** "Using <tool> from <logo> <provider>". */
export function ToolTitle({ view }: { view: ToolView }) {
  const { t } = useTranslation("chat");
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm">
      {view.sentence ? null : (
        <span className="text-muted">{t("tool.using")}</span>
      )}
      <strong className="min-w-0 truncate text-ink">{view.name}</strong>
      {view.talksWith ? <MentionButton handle={view.talksWith} /> : null}
      {view.provider ? (
        <>
          <span className="text-muted">{t("tool.from")}</span>
          <span className="flex items-center gap-1.5 text-ink">
            <ServiceLogo
              name={view.provider.server}
              title={view.provider.title}
              small
            />
            {view.provider.title}
          </span>
        </>
      ) : null}
    </span>
  );
}
