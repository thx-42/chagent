import type {
  SafeItemDetail,
  SafeView,
  SidebarMember,
  TypedFields,
} from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { AgentsPicker } from "./agents-picker.tsx";
import { blank, KindFields, type NewKind, Text } from "./kind-fields.tsx";
import { useSafeItem, useSaveItem } from "./queries.ts";
import { useSafeName } from "./safe-labels.tsx";
import type { Pane } from "./safe-open.tsx";

type Props = {
  workspaceId: string;
  safes: SafeView[];
  members: SidebarMember[];
  onDone: (id?: string) => void;
};

function SafeSelect(props: {
  safes: SafeView[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useTranslation("safe");
  const safeName = useSafeName();
  return (
    <label
      htmlFor="safe-safe"
      className="flex flex-col gap-1 text-sm font-semibold"
    >
      {t("form.safe")}
      <select
        id="safe-safe"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        className="min-h-[var(--touch)] rounded-md border border-line bg-sunken px-3 font-normal"
      >
        {props.safes.map((safe) => (
          <option key={safe.id} value={safe.id}>
            {safeName(safe)}
          </option>
        ))}
      </select>
    </label>
  );
}

function Actions(props: {
  error: Error | null;
  disabled: boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation("safe");
  return (
    <>
      {props.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(props.error)}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={props.disabled}>
          {t("form.save")}
        </Button>
        <Button variant="secondary" onClick={props.onCancel}>
          {t("form.cancel")}
        </Button>
      </div>
    </>
  );
}

function Form({
  props,
  kind,
  known,
}: {
  props: Props;
  kind: NewKind | "passkey";
  known: SafeItemDetail | undefined;
}) {
  const { t } = useTranslation("safe");
  const save = useSaveItem(props.workspaceId);
  const writable = props.safes.filter((safe) => safe.role !== "read");
  const [safeId, setSafeId] = useState(known?.safeId ?? writable[0]?.id ?? "");
  const [name, setName] = useState(known?.name ?? "");
  const [description, setDescription] = useState(known?.description ?? "");
  const [sites, setSites] = useState(known?.sites.join(", ") ?? "");
  const [agents, setAgents] = useState({
    allAgents: known?.allAgents ?? false,
    agentIds: known?.agentIds ?? [],
  });
  const [fields, setFields] = useState<TypedFields | undefined>(
    kind === "passkey"
      ? undefined
      : known && known.fields.kind !== "passkey"
        ? known.fields
        : blank[kind],
  );
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = {
      safeId,
      name: name.trim(),
      description,
      sites: sites.split(/[\s,]+/).filter(Boolean),
      ...agents,
      ...(fields ? { fields } : {}),
    };
    save.mutate(
      { id: known?.id, data },
      { onSuccess: (saved) => props.onDone(saved.id) },
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">
        {known
          ? t("form.editTitle", { name: known.name })
          : t("form.newTitle", { kind: t(`kinds.${kind}`) })}
      </h2>
      <SafeSelect safes={writable} value={safeId} onChange={setSafeId} />
      <Text
        id="safe-name"
        label={t("form.name")}
        value={name}
        placeholder="gmail-perso"
        onChange={setName}
        mono
      />
      <small className="-mt-2 text-xs text-muted">
        {t("form.nameHint", { ref: `{{vault:${name || "nom"}}}` })}
      </small>
      <Text
        id="safe-description"
        label={t("form.description")}
        value={description}
        onChange={setDescription}
      />
      {fields ? <KindFields fields={fields} set={setFields} /> : null}
      <Text
        id="safe-sites"
        label={t("fields.sites")}
        value={sites}
        placeholder="tdac.immigration.go.th"
        onChange={setSites}
      />
      <AgentsPicker
        members={props.members}
        value={agents}
        onChange={setAgents}
      />
      <Actions
        error={save.error}
        disabled={save.isPending || name.trim() === ""}
        onCancel={() => props.onDone(known?.id)}
      />
    </form>
  );
}

/** Creating an item, or changing one (mockup § 4). */
export function ItemForm(
  props: Props & { pane: Extract<Pane, { show: "edit" | "new" }> },
) {
  const { pane } = props;
  const known = useSafeItem(
    props.workspaceId,
    pane.show === "edit" ? pane.id : undefined,
  );
  if (pane.show === "new")
    return (
      <Form key={pane.kind} props={props} kind={pane.kind} known={undefined} />
    );
  if (!known.data) return null;
  return (
    <Form
      key={known.data.id}
      props={props}
      kind={known.data.kind}
      known={known.data}
    />
  );
}
