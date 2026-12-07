import type { SaveSensor } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { Field, GoogleCalendarFields } from "./google-calendar-fields.tsx";
import {
  type GoogleService,
  type ManualKind,
  toGoogle,
  toSave,
  type Values,
} from "./sensor-values.ts";
import { useStartGoogle } from "./sensors-queries.ts";

type Kind = SaveSensor["config"]["kind"];
const kinds = [
  "gmail",
  "imap",
  "caldav",
  "webhook",
] as const satisfies readonly Kind[];
const kindOf = (value: string): Kind =>
  kinds.find((kind) => kind === value) ?? "gmail";

type CalendarSource = "caldav" | "google";
const sources = [
  "caldav",
  "google",
] as const satisfies readonly CalendarSource[];

function KindSelect(props: { value: Kind; onChange: (kind: Kind) => void }) {
  const { t } = useTranslation("settings");
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold">
      {t("sensors.kind")}
      <select
        className={fieldClass}
        value={props.value}
        onChange={(event) => props.onChange(kindOf(event.target.value))}
      >
        {kinds.map((entry) => (
          <option key={entry} value={entry}>
            {t(`sensors.kinds.${entry}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

function SourceChoice(props: {
  value: CalendarSource;
  onChange: (source: CalendarSource) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    // biome-ignore lint/a11y/useSemanticElements: the two-button choice is a group, not a fieldset
    <div
      role="group"
      aria-label={t("sensors.calendarSource")}
      className="flex gap-2"
    >
      {sources.map((entry) => (
        <Button
          key={entry}
          variant={entry === props.value ? "primary" : "secondary"}
          aria-pressed={entry === props.value}
          className="min-h-0 flex-1 px-3 py-2 text-sm"
          onClick={() => props.onChange(entry)}
        >
          {t(`sensors.sources.${entry}`)}
        </Button>
      ))}
    </div>
  );
}

function Credentials(props: {
  values: Values;
  set: (key: keyof Values) => (value: string) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <>
      <Field
        label={t("sensors.user")}
        value={props.values.user}
        onChange={props.set("user")}
      />
      <Field
        label={t("sensors.password")}
        type="password"
        value={props.values.password}
        onChange={props.set("password")}
      />
    </>
  );
}

function ManualFields(props: {
  kind: ManualKind;
  values: Values;
  set: (key: keyof Values) => (value: string) => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <>
      {props.kind === "caldav" ? (
        <>
          <Field
            label={t("sensors.url")}
            value={props.values.url}
            placeholder="https://"
            onChange={props.set("url")}
          />
          <Field
            label={t("sensors.calendar")}
            value={props.values.calendar}
            onChange={props.set("calendar")}
          />
        </>
      ) : null}
      {props.kind === "webhook" ? null : (
        <>
          <Credentials values={props.values} set={props.set} />
          <small className="text-xs text-muted">
            {t(`sensors.passwordHint.${props.kind}`)}
          </small>
        </>
      )}
    </>
  );
}

/** The fields of a new sensor, switched by kind and calendar source. */
function SensorBody(props: {
  kind: Kind;
  source: CalendarSource;
  values: Values;
  saving: boolean;
  starting: boolean;
  error: unknown;
  setKind: (kind: Kind) => void;
  setSource: (source: CalendarSource) => void;
  set: (key: keyof Values) => (value: string) => void;
}) {
  const { t } = useTranslation("settings");
  const isGoogle =
    props.kind === "gmail" ||
    (props.kind === "caldav" && props.source === "google");
  return (
    <>
      <KindSelect value={props.kind} onChange={props.setKind} />
      <Field
        label={t("sensors.name")}
        value={props.values.name}
        onChange={props.set("name")}
      />
      {props.kind === "imap" ? (
        <Field
          label={t("sensors.host")}
          value={props.values.host}
          placeholder="imap.gmail.com"
          onChange={props.set("host")}
        />
      ) : null}
      {props.kind === "caldav" ? (
        <SourceChoice value={props.source} onChange={props.setSource} />
      ) : null}
      {isGoogle ? (
        <GoogleCalendarFields
          service={props.kind === "gmail" ? "gmail" : "calendar"}
          values={props.values}
          saving={props.starting}
          onChange={(key, value) => props.set(key)(value)}
        />
      ) : (
        <>
          <ManualFields
            kind={props.kind === "gmail" ? "imap" : props.kind}
            values={props.values}
            set={props.set}
          />
          <Button
            type="submit"
            disabled={props.saving || !props.values.name.trim()}
          >
            {t("sensors.add")}
          </Button>
        </>
      )}
      {props.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(props.error)}
        </p>
      ) : null}
    </>
  );
}

/** A new sensor: Gmail, a mailbox, a calendar or a webhook, with only what each needs. */
export function SensorForm({
  workspaceId,
  saving,
  onSave,
}: {
  workspaceId: string;
  saving: boolean;
  onSave: (data: SaveSensor) => void;
}) {
  const [kind, setKind] = useState<Kind>("gmail");
  const [source, setSource] = useState<CalendarSource>("caldav");
  const [values, setValues] = useState<Values>({
    name: "",
    host: "",
    user: "",
    password: "",
    url: "",
    calendar: "",
    clientId: "",
    clientSecret: "",
  });
  const service: GoogleService = kind === "gmail" ? "gmail" : "calendar";
  const google = useStartGoogle(workspaceId, service);
  const set = (key: keyof Values) => (value: string) =>
    setValues({ ...values, [key]: value });
  const startGoogle = () =>
    google.mutate(toGoogle(values, service), {
      onSuccess: ({ url }) => window.location.assign(url),
    });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (kind === "gmail") return startGoogle();
    if (kind === "caldav" && source === "google") return startGoogle();
    onSave(toSave(kind, values));
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <SensorBody
        kind={kind}
        source={source}
        values={values}
        saving={saving}
        starting={google.isPending}
        error={google.error}
        setKind={setKind}
        setSource={setSource}
        set={set}
      />
    </form>
  );
}
