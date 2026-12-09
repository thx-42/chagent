import { artifactFileSchema, z } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { currentLocale } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { downloadFiles } from "./artifact-dialogs.tsx";
import type { ArtifactView } from "./queries.ts";

export type Dialog = "rename" | "delete" | null;

function Icon({ path, size = 17 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const icons = {
  more: "M6 12a1 1 0 1 0 .01 0M12 12a1 1 0 1 0 .01 0M18 12a1 1 0 1 0 .01 0",
  close: "M6 6l12 12M18 6L6 18",
  expand: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
} as const;

function VersionSelect({
  view,
  onChoose,
}: {
  view: ArtifactView;
  onChoose: (version: number | undefined) => void;
}) {
  const { t } = useTranslation("artifacts");
  const date = new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: "short",
    timeStyle: "short",
  });
  return (
    <select
      aria-label={t("panel.versionOf", { version: view.version, date: "" })}
      value={view.version}
      onChange={(event) => {
        const chosen = Number(event.target.value);
        onChoose(chosen === view.artifact.version ? undefined : chosen);
      }}
      className="btn btn-sm num px-2"
    >
      {view.versions.map((entry) => (
        <option key={entry.number} value={entry.number}>
          {t("panel.versionOf", {
            version: entry.number,
            date: date.format(entry.createdAt),
          })}
        </option>
      ))}
    </select>
  );
}

function Tabs({
  tab,
  onTab,
}: {
  tab: "preview" | "code";
  onTab: (tab: "preview" | "code") => void;
}) {
  const { t } = useTranslation("artifacts");
  return (
    <span className="seg ml-1">
      {(["preview", "code"] as const).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={tab === name}
          onClick={() => onTab(name)}
          className={cn(tab === name && "on")}
        >
          {t(`panel.${name}`)}
        </button>
      ))}
    </span>
  );
}

export function Header(props: {
  view: ArtifactView;
  tab: "preview" | "code";
  onTab: (tab: "preview" | "code") => void;
  onVersion: (version: number | undefined) => void;
  onShare: () => void;
  onDialog: (dialog: Dialog) => void;
  full: boolean;
  onFull: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const { view } = props;
  const download = async () => {
    const { files } = await api(
      `/api/artifacts/${encodeURIComponent(view.artifact.id)}/files?version=${view.version}`,
      z.object({ files: z.array(artifactFileSchema) }),
    );
    downloadFiles(files);
  };
  return (
    <header className="flex h-14 flex-none items-center gap-2.5 border-b border-line pr-3 pl-5">
      <h2 className="min-w-0 truncate text-[15px] font-semibold">
        {view.artifact.title}
      </h2>
      <VersionSelect view={view} onChoose={props.onVersion} />
      <Tabs tab={props.tab} onTab={props.onTab} />
      <div className="flex-1" />
      <Button size="sm" onClick={props.onShare}>
        {t("panel.share")}
      </Button>
      <button
        type="button"
        className="icon-btn"
        aria-label={props.full ? t("window.leaveFull") : t("window.full")}
        title={props.full ? t("window.leaveFull") : t("window.full")}
        onClick={props.onFull}
      >
        <Icon path={icons.expand} />
      </button>
      <ButtonMenu
        label={t("panel.more")}
        className="icon-btn"
        entries={[
          {
            label: t("panel.rename"),
            onSelect: () => props.onDialog("rename"),
          },
          { label: t("panel.download"), onSelect: () => void download() },
          {
            label: t("panel.fullscreen"),
            onSelect: () => window.open(`/a/${view.artifact.slug}`, "_blank"),
          },
          {
            label: t("panel.delete"),
            danger: true,
            onSelect: () => props.onDialog("delete"),
          },
        ]}
      >
        <Icon path={icons.more} size={18} />
      </ButtonMenu>
      <button
        type="button"
        className="icon-btn"
        aria-label={t("panel.closeLabel")}
        title={t("panel.closeLabel")}
        onClick={props.onClose}
      >
        <Icon path={icons.close} />
      </button>
    </header>
  );
}
