import {
  type SafeFieldsView,
  type SafeItemDetail,
  type SidebarMember,
  totpNow,
} from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { useDeleteItem, useSafeItem } from "./queries.ts";
import { KindMark } from "./safe-labels.tsx";

const small = "min-h-7 px-2 text-xs";

function Field(props: {
  label: string;
  value: string;
  secret?: boolean;
  mono?: boolean;
}) {
  const { t } = useTranslation("safe");
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const hidden = props.secret === true && !shown;
  async function copy() {
    await navigator.clipboard.writeText(props.value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }
  if (props.value === "") return null;
  return (
    <div className="grid gap-0.5 border-b border-line py-2">
      <small className="text-xs text-muted">{props.label}</small>
      <div className="flex items-center gap-2">
        <span
          className={
            props.mono || hidden
              ? "min-w-0 flex-1 truncate font-mono"
              : "min-w-0 flex-1 truncate"
          }
        >
          {hidden ? "••••••••••••" : props.value}
        </span>
        {props.secret ? (
          <Button
            variant="secondary"
            className={small}
            onClick={() => setShown(!shown)}
          >
            {t(shown ? "item.hide" : "item.show")}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          className={small}
          onClick={() => void copy()}
        >
          {t(copied ? "item.copied" : "item.copy")}
        </Button>
      </div>
    </div>
  );
}

/** The site's 2FA code, renewed as it runs out. */
function Totp({ secretKey }: { secretKey: string }) {
  const { t } = useTranslation("safe");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  let current: ReturnType<typeof totpNow>;
  try {
    current = totpNow(secretKey, now);
  } catch {
    return <p className="py-2 text-sm text-danger">{t("item.badTotp")}</p>;
  }
  const code = `${current.code.slice(0, 3)} ${current.code.slice(3)}`;
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <Field
          label={t("fields.totpNow", {
            seconds: Math.ceil(current.remainingMs / 1000),
          })}
          value={code}
          mono
        />
      </div>
    </div>
  );
}

function Fields({ fields }: { fields: SafeFieldsView }) {
  const { t } = useTranslation("safe");
  switch (fields.kind) {
    case "login":
      return (
        <>
          <Field label={t("fields.username")} value={fields.username} />
          <Field label={t("fields.password")} value={fields.password} secret />
          {fields.totp ? <Totp secretKey={fields.totp} /> : null}
        </>
      );
    case "secret":
      return (
        <Field
          label={t(`genres.${fields.genre}`)}
          value={fields.value}
          secret
        />
      );
    case "card":
      return (
        <>
          <Field label={t("fields.holder")} value={fields.holder} />
          <Field label={t("fields.number")} value={fields.number} secret mono />
          <Field label={t("fields.expiry")} value={fields.expiry} />
          <Field label={t("fields.cvc")} value={fields.cvc} secret mono />
        </>
      );
    case "passkey":
      return (
        <>
          <Field label={t("fields.site")} value={fields.rpId} />
          <Field label={t("fields.account")} value={fields.userName} />
        </>
      );
  }
}

function Uses({
  item,
  members,
  workspaceId,
}: {
  item: SafeItemDetail;
  members: SidebarMember[];
  workspaceId: string;
}) {
  const { t } = useTranslation("safe");
  const nameOf = (id: string) =>
    members.find((member) => member.id === id)?.displayName ?? "?";
  const date = new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{t("item.uses")}</h3>
      {item.uses.length === 0 ? (
        <p className="text-xs text-muted">{t("item.noUse")}</p>
      ) : null}
      <ul className="flex flex-col gap-1 text-xs">
        {item.uses.map((use) => (
          <li key={use.id} className="grid grid-cols-[auto_1fr] gap-2">
            <span
              className={use.verdict === "allow" ? "text-ok" : "text-danger"}
            >
              {use.verdict === "allow" ? "✓" : "✕"}
            </span>
            <span>
              {t(use.verdict === "allow" ? "item.used" : "item.blocked", {
                agent: nameOf(use.agentMemberId),
                at: date.format(new Date(use.at)),
                reason: use.reason,
              })}{" "}
              <Link
                to="/w/$workspaceId/t/$threadId"
                params={{ workspaceId, threadId: use.threadId }}
              >
                {t("item.see")}
              </Link>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function agentsText(
  item: SafeItemDetail,
  members: SidebarMember[],
  none: { all: string; none: string },
): string {
  if (item.allAgents) return none.all;
  const names = members
    .filter((member) => item.agentIds.includes(member.id))
    .map((member) => member.displayName);
  return names.length > 0 ? names.join(", ") : none.none;
}

/** One item, opened (mockup § 3, right column). */
export function ItemView(props: {
  workspaceId: string;
  itemId: string;
  members: SidebarMember[];
  onEdit: () => void;
  onGone: () => void;
}) {
  const { t } = useTranslation("safe");
  const item = useSafeItem(props.workspaceId, props.itemId);
  const remove = useDeleteItem(props.workspaceId);
  if (!item.data) return null;
  const data = item.data;
  return (
    <article className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <KindMark kind={data.kind} />
        <h2 className="flex-1 truncate text-lg font-bold">{data.name}</h2>
        <Button variant="secondary" className={small} onClick={props.onEdit}>
          {t("item.edit")}
        </Button>
      </div>
      {data.description ? (
        <p className="text-sm text-muted">{data.description}</p>
      ) : null}
      <Fields fields={data.fields} />
      <Field label={t("fields.sites")} value={data.sites.join(", ")} />
      <div className="grid gap-0.5 border-b border-line py-2">
        <small className="text-xs text-muted">{t("item.agents")}</small>
        <span>
          {agentsText(data, props.members, {
            all: t("item.allAgents"),
            none: t("item.noAgent"),
          })}
        </span>
        <small className="text-xs text-muted">{t("item.agentsHint")}</small>
      </div>
      <Uses
        item={data}
        members={props.members}
        workspaceId={props.workspaceId}
      />
      <Button
        variant="secondary"
        className={`${small} self-start text-danger`}
        onClick={() =>
          window.confirm(t("item.confirmDelete", { name: data.name })) &&
          remove.mutate(data.id, { onSuccess: props.onGone })
        }
      >
        {t("item.delete")}
      </Button>
    </article>
  );
}
