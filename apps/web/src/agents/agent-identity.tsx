import type { AgentDetail } from "@felis/shared";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { ModelLabel } from "../models/model-label.tsx";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";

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
    <header className="relative flex items-end gap-5 px-4 lg:px-0">
      <span className="av av-cat av-xl size-28 flex-none rounded-[30px] shadow-[0_0_0_5px_var(--bg)]">
        <CatAvatar
          seed={header.handle}
          kind="agent"
          appearance={header.appearance}
          size={72}
        />
      </span>
      <div className="min-w-0 flex-1 pb-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5">
          <h1 className="h1 truncate text-[28px]">{header.name}</h1>
          <p className="t3 mono text-[13px]">@{header.handle}</p>
          {detail.personal === undefined ? null : (
            <p className="chip" title={detail.personal.owner.name}>
              {t("identity.ownedBy", { handle: detail.personal.owner.handle })}
            </p>
          )}
          <ModelLabel model={header.model} className="chip ml-1" />
        </div>
        {header.title ? <p className="t2 mt-0.5">{header.title}</p> : null}
      </div>
      <Button disabled={sending} onClick={onSendDm} className="mb-2">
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
    <div className="field">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
      />
    </div>
  );
}
