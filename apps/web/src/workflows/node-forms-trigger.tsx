import type { SensorView } from "@chagent/shared";
import type { JSX } from "react";
import { useTranslation } from "react-i18next";
import {
  type ConfigOf,
  NumberField,
  SelectField,
  TextField,
} from "./node-forms-fields.tsx";
import { sensorChoices, useWorkspaceSensors } from "./sensor-options.ts";

export function SensorField({
  kind,
  sensor,
  onChange,
}: {
  kind: SensorView["kind"] | readonly SensorView["kind"][];
  sensor: string;
  onChange: (sensor: string) => void;
}): JSX.Element {
  const { t } = useTranslation("workflows");
  const sensors = useWorkspaceSensors();
  return (
    <SelectField
      label={t("forms.sensor")}
      value={sensor}
      options={sensorChoices(sensors, kind, sensor, t("forms.choose"))}
      onChange={onChange}
    />
  );
}

export function ScheduleForm({
  config,
  onChange,
}: {
  config: ConfigOf<"schedule">;
  onChange: (config: ConfigOf<"schedule">) => void;
}): JSX.Element {
  const { t } = useTranslation("workflows");
  return (
    <TextField
      label={t("forms.schedule.cron")}
      value={config.cron}
      maxLength={120}
      onChange={(cron) => onChange({ ...config, cron })}
    />
  );
}

export function MailForm({
  config,
  onChange,
}: {
  config: ConfigOf<"mail">;
  onChange: (config: ConfigOf<"mail">) => void;
}): JSX.Element {
  return (
    <SensorField
      kind={["imap", "gmail"]}
      sensor={config.sensor}
      onChange={(sensor) => onChange({ ...config, sensor })}
    />
  );
}

export function WebhookForm({
  config,
  onChange,
}: {
  config: ConfigOf<"webhook">;
  onChange: (config: ConfigOf<"webhook">) => void;
}): JSX.Element {
  return (
    <SensorField
      kind="webhook"
      sensor={config.sensor}
      onChange={(sensor) => onChange({ ...config, sensor })}
    />
  );
}

export function CalendarForm({
  config,
  onChange,
}: {
  config: ConfigOf<"calendar">;
  onChange: (config: ConfigOf<"calendar">) => void;
}): JSX.Element {
  const { t } = useTranslation("workflows");
  return (
    <>
      <SensorField
        kind="caldav"
        sensor={config.sensor}
        onChange={(sensor) => onChange({ ...config, sensor })}
      />
      <NumberField
        label={t("forms.calendar.minutesBefore")}
        value={config.minutesBefore}
        min={0}
        max={10_080}
        onChange={(minutesBefore) => onChange({ ...config, minutesBefore })}
      />
    </>
  );
}

export function ManualForm(): JSX.Element {
  const { t } = useTranslation("workflows");
  return <p className="text-sm text-ink-3">{t("forms.manual.note")}</p>;
}
