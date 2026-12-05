import type { GoogleCalendarStart, SaveSensor } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { Field, GoogleCalendarFields } from "./google-calendar-fields.tsx";
import { useStartGoogleCalendar } from "./sensors-queries.ts";

type Kind = SaveSensor["config"]["kind"];
const kinds = ["imap", "caldav", "webhook"] as const satisfies readonly Kind[];
const kindOf = (value: string): Kind =>
  kinds.find((kind) => kind === value) ?? "imap";

type CalendarSource = "caldav" | "google";
const sources = [
  "caldav",
  "google",
] as const satisfies readonly CalendarSource[];

type Values = Record<
  | "name"
  | "host"
  | "user"
  | "password"
  | "url"
  | "calendar"
  | "clientId"
  | "clientSecret",
  string
>;

function toSave(kind: Kind, v: Values): SaveSensor {
  const name = v.name.trim();
  if (kind === "webhook") return { name, config: { kind } };
  if (kind === "imap") {
    return {
      name,
      config: {
        kind,
        host: v.host,
        port: 993,
        secure: true,
        user: v.user,
        password: v.password,
        mailbox: "INBOX",
        everyMinutes: 5,
      },
    };
  }
  return {
    name,
    config: {
      kind,
      url: v.url,
      user: v.user,
      password: v.password,
      everyMinutes: 15,
      ...(v.calendar.trim() ? { calendar: v.calendar.trim() } : {}),
    },
  };
}

function toGoogle(v: Values): GoogleCalendarStart {
  const calendar = v.calendar.trim();
  return {
    name: v.name.trim(),
    user: v.user.trim(),
    clientId: v.clientId.trim(),
    clientSecret: v.clientSecret,
    ...(calendar ? { calendar } : {}),
  };
}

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
  kind: Kind;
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
  const isGoogle = props.kind === "caldav" && props.source === "google";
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
          values={props.values}
          saving={props.starting}
          onChange={(key, value) => props.set(key)(value)}
        />
      ) : (
        <>
          <ManualFields
            kind={props.kind}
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

/** A new sensor: a mailbox, a calendar or a webhook, with only what each needs. */
export function SensorForm({
  workspaceId,
  saving,
  onSave,
}: {
  workspaceId: string;
  saving: boolean;
  onSave: (data: SaveSensor) => void;
}) {
  const [kind, setKind] = useState<Kind>("imap");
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
  const google = useStartGoogleCalendar(workspaceId);
  const set = (key: keyof Values) => (value: string) =>
    setValues({ ...values, [key]: value });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (kind === "caldav" && source === "google") {
      google.mutate(toGoogle(values), {
        onSuccess: ({ url }) => window.location.assign(url),
      });
      return;
    }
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
