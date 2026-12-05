import type { ComputerStatus } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { ComputerRights } from "./agent-computers.tsx";
import {
  useComputer,
  useComputerControl,
  useComputerSettings,
} from "./queries.ts";
import { ScreenPanel } from "./screen-panel.tsx";

function failureText(failure: unknown): string {
  return failure instanceof ApiError
    ? failure.message
    : i18n.t("computer:actionFailed");
}

function AccessChoice({
  status,
  onChange,
}: {
  status: ComputerStatus;
  onChange: (access: ComputerStatus["access"]) => void;
}) {
  const { t } = useTranslation("computer");
  const options = ["full", "ask"] as const;
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <b className="text-sm">{t("access.title")}</b>
          <p className="text-xs text-muted">{t("access.hint")}</p>
        </div>
        <fieldset
          className="flex rounded-sm border border-line"
          aria-label={t("access.title")}
        >
          {options.map((value) => (
            <Button
              key={value}
              variant={status.access === value ? "primary" : "ghost"}
              className="min-h-9 rounded-none px-3 shadow-none"
              aria-pressed={status.access === value}
              onClick={() => onChange(value)}
            >
              {t(`access.${value}.label`)}
            </Button>
          ))}
        </fieldset>
      </div>
      <p className="text-xs text-muted">{t(`access.${status.access}.hint`)}</p>
    </div>
  );
}

function PowerButtons({
  status,
  busy,
  onControl,
}: {
  status: ComputerStatus;
  busy: boolean;
  onControl: (action: "start" | "stop" | "reset") => void;
}) {
  const { t } = useTranslation("computer");
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() => onControl(status.state === "running" ? "stop" : "start")}
      >
        {t(status.state === "running" ? "power.stop" : "power.start")}
      </Button>
      <Button
        variant="secondary"
        className="text-danger"
        disabled={busy}
        onClick={() => {
          if (window.confirm(t("power.resetConfirm"))) {
            onControl("reset");
          }
        }}
      >
        {t("power.reset")}
      </Button>
    </div>
  );
}

function Heading({ available }: { available: boolean }) {
  const { t } = useTranslation("computer");
  return (
    <div className="grid gap-1">
      <h2 className="font-semibold">{t("title")}</h2>
      <p className="text-xs text-muted">
        {t(available ? "agent.hint" : "unavailable")}
      </p>
    </div>
  );
}

/** The computer section of an agent's page: the right and its use. */
export function ComputerSettings({
  agentId,
  agentName,
}: {
  agentId: string;
  agentName: string;
}) {
  const status = useComputer(agentId).data;
  const { t } = useTranslation("computer");
  const [screen, setScreen] = useState(false);
  const settings = useComputerSettings(agentId);
  const control = useComputerControl(agentId);
  const [error, setError] = useState<string>();
  if (status === undefined) return null;

  function act(run: () => Promise<unknown>) {
    setError(undefined);
    run().catch((failure: unknown) => setError(failureText(failure)));
  }
  const busy = settings.isPending || control.isPending;
  const set = (enabled: boolean, access = status.access) =>
    act(() => settings.mutateAsync({ enabled, access }));
  const stateLine = status.using
    ? t("statusLine.using")
    : status.waiting
      ? t("statusLine.waiting")
      : t("statusLine.idle");

  return (
    <section
      aria-label={t("title")}
      className="grid gap-4 rounded-md border border-line bg-surface p-4"
    >
      <Heading available={status.available} />
      {status.available ? (
        <ComputerRights
          agentId={agentId}
          agentName={agentName}
          status={status}
          busy={busy}
          onFirst={() => set(true)}
        />
      ) : null}
      {status.enabled ? (
        <p className="text-xs text-muted">{stateLine}</p>
      ) : null}
      {status.available && status.enabled ? (
        <>
          <PowerButtons
            status={status}
            busy={busy}
            onControl={(action) => act(() => control.mutateAsync({ action }))}
          />
          {status.computerId !== null ? (
            screen ? (
              <ScreenPanel
                agentId={agentId}
                agentName={agentName}
                onClose={() => setScreen(false)}
              />
            ) : (
              <Button variant="secondary" onClick={() => setScreen(true)}>
                {t("showScreen")}
              </Button>
            )
          ) : null}
          <AccessChoice
            status={status}
            onChange={(access) => set(true, access)}
          />
        </>
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
