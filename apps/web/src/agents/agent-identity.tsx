import type { AgentDetail } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { ModelLabel } from "../models/model-label.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";

/** Presentational shell shared by the edit page and static tests. */
export function AgentIdentity({
  detail,
  onSendDm,
  sending,
}: {
  detail: AgentDetail;
  onSendDm: () => void;
  sending: boolean;
}) {
  const { t } = useTranslation("agents");
  const { header } = detail.file;
  return (
    <header className="flex items-center gap-3">
      <CatAvatar
        seed={header.handle}
        kind="agent"
        appearance={header.appearance}
        size={48}
      />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-xl font-bold">{header.name}</h1>
        <p className="font-mono text-xs text-muted">@{header.handle}</p>
        {header.title ? (
          <p className="text-sm font-medium text-accent">{header.title}</p>
        ) : null}
      </div>
      <ModelLabel model={header.model} className="text-sm font-medium" />
      <Button variant="secondary" disabled={sending} onClick={onSendDm}>
        {t(sending ? "identity.opening" : "identity.sendDm")}
      </Button>
    </header>
  );
}

export function Field({
  label,
  id,
  value,
  onChange,
  maxLength,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
}) {
  return (
    <label htmlFor={id} className={fieldClass}>
      {label}
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
        className="font-normal"
      />
    </label>
  );
}
