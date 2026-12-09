import type { ChagentDesktop, UpdateState } from "@chagent/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { desktopBridge } from "../desktop/bridge.ts";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { RowIcon } from "./section.tsx";

const updateKey = ["desktop", "update"] as const;
const releasesUrl = "https://github.com/thx-42/chagent/releases";
const sourceUrl = "https://github.com/thx-42/chagent";

function useUpdateState(bridge: ChagentDesktop | undefined) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: updateKey,
    queryFn: async () => {
      if (bridge === undefined) throw new Error("desktop bridge missing");
      return bridge.update();
    },
    enabled: bridge !== undefined,
  });
  useEffect(() => {
    if (bridge === undefined) return;
    return bridge.onUpdate((next) => queryClient.setQueryData(updateKey, next));
  }, [bridge, queryClient]);
  return {
    state: query.data,
    publish: (next: UpdateState) => queryClient.setQueryData(updateKey, next),
  };
}

type NextUpdate = NonNullable<UpdateState["next"]>;

function UpdateNotice({
  next,
  onRestart,
}: {
  next: NextUpdate;
  onRestart: () => void;
}) {
  const { t } = useTranslation("settings");
  if (next.state === "ready") {
    return (
      <div className="glow flex items-center gap-3.5 p-[18px]">
        <i className="dot busy" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[15px]">
            {t("about.update.readyTitle", { version: next.version })}
          </p>
          <p className="mt-0.5 text-ink-2 text-[13px]">
            {t("about.update.readyText")}
          </p>
        </div>
        <Button onClick={onRestart}>{t("about.update.restart")}</Button>
      </div>
    );
  }
  if (next.state === "downloading") {
    return (
      <div className="glow flex items-center gap-3.5 p-[18px]">
        <i className="dot busy" />
        <p className="font-semibold text-[15px]">
          {t("about.update.downloadingTitle", { version: next.version })}
        </p>
      </div>
    );
  }
  return (
    <div className="glow flex items-center gap-3.5 p-[18px]">
      <i className="dot err" />
      <p className="text-[15px]">
        {t("about.update.failedText", { version: next.version })}
      </p>
    </div>
  );
}

function Notes({ version, notes }: { version: string; notes: string }) {
  const { t } = useTranslation("settings");
  if (notes.trim() === "") return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="eyebrow">{t("about.notesTitle", { version })}</h3>
      <p className="t2 whitespace-pre-line text-sm leading-relaxed">{notes}</p>
    </div>
  );
}

function AppIdentity({ state }: { state: UpdateState }) {
  const { t } = useTranslation("settings");
  const arch =
    state.arch === "arm64"
      ? t("about.app.appleSilicon")
      : state.arch === "x64"
        ? t("about.app.intel")
        : state.arch;
  return (
    <div className="flex flex-col items-center gap-3 py-2">
      <span className="glow grid size-24 flex-none place-items-center rounded-[22px]">
        <CatAvatar seed="chagent" kind="human" size={60} still />
      </span>
      <h2 className="h1">{t("about.app.name")}</h2>
      <p className="mono t3 text-[13px]">
        {t("about.app.version", { version: state.current, arch })}
      </p>
    </div>
  );
}

function TrustAndAuto({
  state,
  onAutoChange,
}: {
  state: UpdateState;
  onAutoChange: (auto: boolean) => void;
}) {
  const { t } = useTranslation("settings");
  if (!state.updatable) {
    return (
      <div className="card t2 px-[22px] py-5 text-sm">
        {t("about.app.development")}
      </div>
    );
  }
  return (
    <div className="card overflow-hidden p-0">
      <div className="flex items-center gap-3 px-4 py-3">
        <RowIcon>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        </RowIcon>
        <div className="flex-1">
          <div className="font-semibold text-[13.5px]">
            {t("about.app.signed")}
          </div>
          <div className="t3 text-xs">{t("about.app.signedHint")}</div>
        </div>
      </div>
      <label className="flex items-center gap-3 border-line border-t px-4 py-3 text-sm">
        <span className="flex-1">
          <span className="block font-semibold text-[13.5px]">
            {t("about.auto.title")}
          </span>
          <span className="t3 text-xs">{t("about.auto.hint")}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label={t("about.auto.title")}
          aria-checked={state.auto}
          className="peer sr-only"
          checked={state.auto}
          onChange={(event) => onAutoChange(event.target.checked)}
        />
        <span
          aria-hidden="true"
          className={cn(
            "switch peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
            state.auto && "on",
          )}
        />
      </label>
    </div>
  );
}

function InstallRow({ origin }: { origin: string }) {
  const { t } = useTranslation("settings");
  const [copied, setCopied] = useState(false);
  const command = `curl -fsSL ${origin}/mac | sh`;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="eyebrow">{t("about.install.title")}</h3>
      <div className="card flex items-center gap-3 px-3.5 py-2.5">
        <code className="mono grow break-all text-sm">{command}</code>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(command)
              .then(() => setCopied(true));
          }}
        >
          {copied ? t("about.install.copied") : t("about.install.copy")}
        </Button>
      </div>
    </div>
  );
}

function ExternalIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-3.5 flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />
    </svg>
  );
}

function AboutLinks() {
  const { t } = useTranslation("settings");
  return (
    <div className="flex justify-center gap-2">
      <a
        className="btn btn-sm btn-ghost"
        href={releasesUrl}
        target="_blank"
        rel="noreferrer"
      >
        {t("about.links.releases")}
        <ExternalIcon />
      </a>
      <a
        className="btn btn-sm btn-ghost"
        href={sourceUrl}
        target="_blank"
        rel="noreferrer"
      >
        {t("about.links.source")}
        <ExternalIcon />
      </a>
    </div>
  );
}

function AboutContent({
  bridge,
  state,
  publish,
}: {
  bridge: ChagentDesktop;
  state: UpdateState;
  publish: (next: UpdateState) => void;
}) {
  const { t } = useTranslation("settings");
  const [failed, setFailed] = useState(false);
  const restart = () => {
    void bridge.restartToUpdate().catch(() => setFailed(true));
  };
  const toggleAuto = (auto: boolean) => {
    void bridge.setAutoUpdate(auto).then(publish, () => setFailed(true));
  };
  return (
    <div className="flex flex-col gap-6">
      {state.next === null ? null : (
        <>
          <UpdateNotice next={state.next} onRestart={restart} />
          <Notes version={state.next.version} notes={state.next.notes} />
        </>
      )}
      <AppIdentity state={state} />
      <TrustAndAuto state={state} onAutoChange={toggleAuto} />
      <InstallRow origin={window.location.origin} />
      {failed ? (
        <p role="alert" className="text-danger text-sm">
          {t("about.actionFailed")}
        </p>
      ) : null}
      <AboutLinks />
    </div>
  );
}

/** Settings › About, in the Mac app only: the version, its update and its links (D-199). */
export function AboutPage() {
  const { t } = useTranslation("settings");
  const bridge = desktopBridge();
  const { state, publish } = useUpdateState(bridge);
  if (bridge === undefined || state === undefined) return null;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="h1">{t("sections.about")}</h2>
      </div>
      <AboutContent bridge={bridge} state={state} publish={publish} />
    </div>
  );
}
