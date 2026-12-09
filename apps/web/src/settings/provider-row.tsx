import { providerTestSchema } from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { MenuEntry } from "../app-views/menu.tsx";
import { api } from "../lib/api.ts";
import { providerBrand } from "../models/provider-brand.ts";
import { errorText } from "./errors.ts";
import {
  Frame,
  MoreMenu,
  type RowProps,
  useLimits,
  useRemove,
} from "./provider-row-parts.tsx";
import { SubscriptionRow } from "./provider-subscription-row.tsx";

function ApiKeyRow(props: RowProps) {
  const { t } = useTranslation("settings");
  const { provider } = props.row;
  const [message, setMessage] = useState<string>();
  const limits = useLimits(props);
  const remove = useRemove(props, t("providerCard.removeWhatKey"), (e) =>
    setMessage(errorText(e)),
  );
  const test = useMutation({
    mutationFn: () =>
      api(
        `/api/providers/${encodeURIComponent(provider.id)}/test`,
        providerTestSchema,
        { method: "POST", body: {} },
      ),
    onSuccess: (result) =>
      setMessage(
        t("providerCard.modelsAvailable", { count: result.models.length }),
      ),
    onError: (failure) => setMessage(errorText(failure)),
  });
  const entries: MenuEntry[] = [
    {
      label: test.isPending
        ? t("providerCard.testing")
        : t("providerCard.test"),
      disabled: test.isPending,
      onSelect: () => test.mutate(),
    },
    ...limits.entries,
    remove,
  ];
  return (
    <Frame
      row={props.row}
      subtitle={
        <span title={provider.apiKeyRef ?? undefined}>
          {t("providerCard.apiKey")}
        </span>
      }
      actions={
        <MoreMenu
          name={providerBrand(provider.preset).label}
          entries={entries}
        />
      }
      details={[
        message === undefined ? null : (
          <p key="message" role="status" className="t3 text-xs">
            {message}
          </p>
        ),
        limits.form,
      ]}
    />
  );
}

/** One provider, as a row of the mockup's providers' table. */
export function ProviderRow(props: RowProps) {
  return providerBrand(props.row.provider.preset).subscription ? (
    <SubscriptionRow {...props} />
  ) : (
    <ApiKeyRow {...props} />
  );
}
