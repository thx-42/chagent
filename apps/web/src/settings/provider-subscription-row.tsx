import type { SubscriptionStatus } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MenuEntry } from "../app-views/menu.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import {
  Frame,
  MoreMenu,
  planLabel,
  type RowProps,
  useLimits,
  useRemove,
} from "./provider-row-parts.tsx";
import { QuotaBar } from "./quota-bar.tsx";
import { PendingLogin } from "./subscription-connection.tsx";
import {
  useLogoutChatgpt,
  useRestartChatgptLogin,
  useSubscriptionStatus,
} from "./subscription-queries.ts";

function StatusLine({ props }: { props: RowProps }) {
  const { t } = useTranslation("settings");
  const { provider } = props.row;
  const data = useSubscriptionStatus(provider.id).data;
  if (data?.state === "connected") {
    const status = planLabel(provider.preset, data.plan);
    return (
      <>
        <i className="dot" />
        {data.email
          ? t("providerCard.statusEmail", { status, email: data.email })
          : status}
      </>
    );
  }
  return (
    <>
      <i className="dot off" />
      {data?.state === "pending"
        ? t("providerCard.pending")
        : t("providerCard.disconnected")}
    </>
  );
}

/** What only a subscription shows under its row: a login, an error, its quotas. */
function SubscriptionDetails({
  data,
}: {
  data: SubscriptionStatus | undefined;
}) {
  if (data?.state === "pending") return <PendingLogin login={data.login} />;
  if (data?.state === "error") {
    return <p className="text-sm text-danger">{data.message}</p>;
  }
  const quotas = data?.state === "connected" ? data.quotas : null;
  if (!quotas) return null;
  return (
    <div className="grid grid-cols-2 gap-4">
      {[quotas.primary, quotas.secondary].map((window) =>
        window ? (
          <QuotaBar key={window.windowMinutes ?? 0} window={window} />
        ) : null,
      )}
    </div>
  );
}

export function SubscriptionRow(props: RowProps) {
  const { t } = useTranslation("settings");
  const { workspaceId, row } = props;
  const status = useSubscriptionStatus(row.provider.id);
  const restart = useRestartChatgptLogin(workspaceId, row.provider.id);
  const logout = useLogoutChatgpt(workspaceId, row.provider.id);
  const [failure, setFailure] = useState<unknown>();
  const limits = useLimits(props);
  const remove = useRemove(
    props,
    t("providerCard.removeWhatConnection"),
    setFailure,
  );
  const chatgpt = row.provider.preset === "chatgpt";
  const data = status.data;
  const shownFailure = status.error ?? restart.error ?? logout.error ?? failure;
  const entries: MenuEntry[] = [
    { label: t("providerCard.refresh"), onSelect: () => void status.refetch() },
    ...(chatgpt && data?.state === "connected"
      ? [
          {
            label: t("providerCard.logout"),
            onSelect: () => {
              if (window.confirm(t("providerCard.logoutConfirm")))
                logout.mutate();
            },
          },
        ]
      : []),
    ...limits.entries,
    remove,
  ];
  return (
    <Frame
      row={row}
      subtitle={<StatusLine props={props} />}
      actions={
        <>
          {chatgpt &&
          (data?.state === "disconnected" || data?.state === "error") ? (
            <Button
              size="sm"
              onClick={() => restart.mutate()}
              disabled={restart.isPending}
            >
              {t("providerCard.connect")}
            </Button>
          ) : null}
          <MoreMenu
            name={providerBrand(row.provider.preset).label}
            entries={entries}
          />
        </>
      }
      details={[
        data?.state === "pending" ||
        data?.state === "error" ||
        (data?.state === "connected" && data.quotas) ? (
          <SubscriptionDetails key="status" data={data} />
        ) : null,
        shownFailure ? (
          <p key="failure" role="alert" className="text-sm text-danger">
            {errorText(shownFailure)}
          </p>
        ) : null,
        limits.form,
      ]}
    />
  );
}
