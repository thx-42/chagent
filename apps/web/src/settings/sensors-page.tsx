import type { SensorHook, SensorView } from "@chagent/shared";
import { useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { usePlaces } from "../space/places.ts";
import { Button } from "../ui/button.tsx";
import { Card, CardTitle } from "../ui/card.tsx";
import { errorText } from "./errors.ts";
import { SensorForm } from "./sensor-form.tsx";
import {
  useDeleteSensor,
  useSaveSensor,
  useSensors,
  useTestSensor,
} from "./sensors-queries.ts";

/** What Google's return said. */
function GoogleOutcome() {
  const { t } = useTranslation("settings");
  const { google } = useSearch({ from: "/app/settings" });
  if (!google) return null;
  return (
    <p
      role="status"
      className={cn(
        "rounded-sm border border-line p-3 text-sm",
        google === "connected" ? "text-ok" : "text-danger",
      )}
    >
      {t(`sensors.google.${google}`)}
    </p>
  );
}

function SensorRow({
  workspaceId,
  sensor,
}: {
  workspaceId: string;
  sensor: SensorView;
}) {
  const { t, i18n } = useTranslation("settings");
  const test = useTestSensor(workspaceId);
  const remove = useDeleteSensor(workspaceId);
  const result = test.data;
  return (
    <li className="flex flex-col gap-1 border-b border-line py-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="mr-auto">
          {sensor.name}{" "}
          <small className="text-muted">
            · {t(`sensors.kinds.${sensor.kind}`)}
          </small>
        </strong>
        {sensor.kind === "webhook" ? null : (
          <Button
            variant="secondary"
            className="min-h-0 px-2 py-1"
            disabled={test.isPending}
            onClick={() => test.mutate(sensor.id)}
          >
            {t("sensors.test")}
          </Button>
        )}
        <Button
          variant="ghost"
          className="min-h-0 px-2 py-1"
          disabled={remove.isPending}
          onClick={() => remove.mutate(sensor.id)}
        >
          {t("sensors.remove")}
        </Button>
      </div>
      {sensor.config.kind === "caldav" ? (
        <small className="break-all text-xs text-muted">
          {sensor.config.google
            ? t("sensors.sources.google")
            : sensor.config.url}
        </small>
      ) : null}
      <small className="text-xs text-muted">
        {sensor.kind === "webhook"
          ? t("sensors.hookUrl", {
              url: `${window.location.origin}/hooks/${sensor.id}`,
            })
          : sensor.checkedAt
            ? t("sensors.checked", {
                at: new Date(sensor.checkedAt).toLocaleString(i18n.language),
              })
            : t("sensors.never")}
      </small>
      {sensor.error ? (
        <p role="alert" className="text-xs text-danger">
          {t("sensors.failed", { code: sensor.error })}
        </p>
      ) : null}
      {result ? (
        <p role="status" className="text-xs text-ok">
          {result.calendars
            ? t("sensors.calendars", { names: result.calendars.join(", ") })
            : t("sensors.messages", { count: result.messages ?? 0 })}
        </p>
      ) : null}
      {test.error || remove.error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(test.error ?? remove.error)}
        </p>
      ) : null}
    </li>
  );
}

/** Shown once: the webhook's address and secret, to copy now. */
function NewHook({ hook }: { hook: SensorHook }) {
  const { t } = useTranslation("settings");
  return (
    <div
      role="status"
      className="rounded-md border border-accent bg-accent-soft p-3 text-sm"
    >
      <p className="font-semibold">{t("sensors.hookOnce")}</p>
      <code className="block break-all">{`${window.location.origin}${hook.url}`}</code>
      <code className="block break-all">
        Authorization: Bearer {hook.secret}
      </code>
    </div>
  );
}

function WorkspaceSensors({
  workspaceId,
  name,
  titled,
}: {
  workspaceId: string;
  name: string;
  titled: boolean;
}) {
  const { t } = useTranslation("settings");
  const sensors = useSensors(workspaceId);
  const save = useSaveSensor(workspaceId);
  const [hook, setHook] = useState<SensorHook>();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="flex flex-col gap-2">
        <CardTitle>
          {titled ? t("sensors.titleIn", { name }) : t("sensors.title")}
        </CardTitle>
        <p className="text-sm text-muted">{t("sensors.intro")}</p>
        {sensors.error ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(sensors.error)}
          </p>
        ) : null}
        <ul>
          {(sensors.data?.sensors ?? []).map((sensor) => (
            <SensorRow
              key={sensor.id}
              workspaceId={workspaceId}
              sensor={sensor}
            />
          ))}
        </ul>
        {sensors.data?.sensors.length === 0 ? (
          <p className="text-sm text-muted">{t("sensors.empty")}</p>
        ) : null}
      </Card>
      <Card className="flex flex-col gap-3">
        <CardTitle>{t("sensors.new")}</CardTitle>
        {hook ? <NewHook hook={hook} /> : null}
        <SensorForm
          workspaceId={workspaceId}
          saving={save.isPending}
          onSave={(data) =>
            save.mutate(
              { data },
              { onSuccess: (created) => setHook(created.hook) },
            )
          }
        />
        {save.error ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(save.error)}
          </p>
        ) : null}
      </Card>
    </div>
  );
}

/** ⚙ › Sensors: mailboxes, calendars and webhooks that start workflows. */
export function SensorsPage() {
  // One's own calendar is plugged into one's own space.
  const workspaces = usePlaces();
  return (
    <div className="flex flex-col gap-8">
      <GoogleOutcome />
      {workspaces.map((workspace) => (
        <WorkspaceSensors
          key={workspace.id}
          workspaceId={workspace.id}
          name={workspace.name}
          titled={workspaces.length > 1}
        />
      ))}
    </div>
  );
}
