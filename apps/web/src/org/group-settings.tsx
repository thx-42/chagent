import { groupColors, type OrgGroup } from "@felis/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import type { Frame } from "./org-group.tsx";
import { useChangeOrg } from "./org-queries.ts";

const input = "input w-full";
const caption = "label";

type Change = ReturnType<typeof useChangeOrg>;

function NameField({ group, change }: { group: OrgGroup; change: Change }) {
  const { t } = useTranslation("rooms");
  const [name, setName] = useState(group.name);
  const rename = () => {
    const next = name.trim();
    if (next && next !== group.name) {
      change.mutate({
        kind: "update",
        groupId: group.id,
        body: { name: next },
      });
    }
  };
  return (
    <label className={cn("grid gap-1.5", caption)}>
      {t("org.group.name")}
      <input
        className={input}
        value={name}
        maxLength={40}
        onChange={(event) => setName(event.target.value)}
        onBlur={rename}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) rename();
        }}
      />
    </label>
  );
}

function Colours({ group, change }: { group: OrgGroup; change: Change }) {
  const { t } = useTranslation("rooms");
  return (
    <fieldset className="grid gap-1">
      <legend className={caption}>{t("org.group.color")}</legend>
      <span className="flex flex-wrap gap-1.5">
        {groupColors.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={t(`org.colors.${color}`)}
            aria-pressed={color === group.color}
            className={cn(
              `org-${color} org-swatch h-6 w-6 rounded-full border-2`,
              color === group.color ? "border-ink" : "border-transparent",
            )}
            onClick={() =>
              change.mutate({
                kind: "update",
                groupId: group.id,
                body: { color },
              })
            }
          />
        ))}
      </span>
    </fieldset>
  );
}

function ChiefField(props: Frame & { change: Change }) {
  const { t } = useTranslation("rooms");
  const { group } = props;
  const members = [props.chief, ...props.crew].flatMap((entry) =>
    entry ? [entry.member] : [],
  );
  if (members.length === 0) return null;
  return (
    <label className={cn("grid gap-1.5", caption)}>
      {t("org.group.chief")}
      <select
        className={input}
        value={group.chiefMemberId ?? ""}
        onChange={(event) =>
          props.change.mutate({
            kind: "update",
            groupId: group.id,
            body: { chiefMemberId: event.target.value },
          })
        }
      >
        {members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.displayName}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The group's settings, beside its frame: name, colour, chief, removal. */
export function GroupSettings(props: Frame & { close: () => void }) {
  const { t } = useTranslation("rooms");
  const { group } = props;
  const change = useChangeOrg(props.workspaceId);
  return (
    <div className="pop absolute top-0 left-[calc(100%+1rem)] z-20 grid w-80 cursor-default gap-3 px-[18px] py-4 text-sm">
      <div className="flex items-center justify-between border-b border-line pb-2.5">
        <strong className="font-semibold">{t("org.group.title")}</strong>
        <button
          type="button"
          className="icon-btn"
          aria-label={t("org.close")}
          onClick={props.close}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <NameField key={group.name} group={group} change={change} />
      <Colours group={group} change={change} />
      <ChiefField {...props} change={change} />
      {change.error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(change.error)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          variant="danger"
          size="sm"
          onClick={() => change.mutate({ kind: "delete", groupId: group.id })}
        >
          {t("org.group.delete")}
        </Button>
      </div>
    </div>
  );
}
