import type { ProviderUsage } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { LimitField } from "./limit-field.tsx";
import { fieldText, parseAmount, parseWhole } from "./limits-model.ts";
import { useSetProviderLimits } from "./limits-queries.ts";
import type { UsageFigures } from "./provider-rows.ts";

type Props = {
  workspaceId: string;
  usage: ProviderUsage;
  /** A subscription has only its tokens: no price (D-138). */
  subscription: boolean;
};

function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("settings");
  return <LimitField {...props} placeholder={t("providerUsage.none")} />;
}

/** The cap and the prices of a provider, typed by an owner of the workspace. */
export function ProviderLimitsForm({
  onDone,
  ...props
}: Props & { onDone: () => void }) {
  const { t } = useTranslation("settings");
  const locale = currentLocale();
  const { usage, subscription } = props;
  const save = useSetProviderLimits(props.workspaceId, usage.providerId);
  const [cap, setCap] = useState(fieldText(usage.monthlyTokenCap, locale));
  const [input, setInput] = useState(
    fieldText(usage.inputPricePerMillion, locale),
  );
  const [output, setOutput] = useState(
    fieldText(usage.outputPricePerMillion, locale),
  );
  const limits = {
    monthlyTokenCap: parseWhole(cap),
    inputPricePerMillion: subscription ? null : parseAmount(input),
    outputPricePerMillion: subscription ? null : parseAmount(output),
  };
  const invalid = Object.values(limits).includes(undefined);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const { monthlyTokenCap, inputPricePerMillion, outputPricePerMillion } =
          limits;
        if (
          monthlyTokenCap === undefined ||
          inputPricePerMillion === undefined ||
          outputPricePerMillion === undefined
        )
          return;
        save.mutate(
          { monthlyTokenCap, inputPricePerMillion, outputPricePerMillion },
          { onSuccess: onDone },
        );
      }}
    >
      <div className="grid grid-cols-3 gap-3">
        <Field
          label={t("providerUsage.capField")}
          value={cap}
          onChange={setCap}
        />
        {subscription ? null : (
          <>
            <Field
              label={t("providerUsage.inputPrice")}
              value={input}
              onChange={setInput}
            />
            <Field
              label={t("providerUsage.outputPrice")}
              value={output}
              onChange={setOutput}
            />
          </>
        )}
      </div>
      {invalid ? (
        <p className="t3 text-xs">{t("providerUsage.invalid")}</p>
      ) : null}
      {save.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(save.error)}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>
          {t("providerUsage.cancel")}
        </Button>
        <Button type="submit" size="sm" disabled={invalid || save.isPending}>
          {t("providerUsage.save")}
        </Button>
      </div>
    </form>
  );
}

/** The row's cap: "4 M jetons / mois", or a dash without one. */
export function CapCell({ figures }: { figures: UsageFigures | null }) {
  const { t } = useTranslation("settings");
  return (
    <span className="num text-[13px]">
      {figures?.cap ? t("providerUsage.cap", { value: figures.cap }) : "—"}
    </span>
  );
}

/** The month's tokens against the cap, with the estimate in dollars. */
export function UsageCell({ figures }: { figures: UsageFigures | null }) {
  const { t } = useTranslation("settings");
  return (
    <span className="flex items-center gap-3">
      <span className="grow">
        <span className="bar block h-1">
          <i style={{ width: `${figures?.percent ?? 0}%` }} />
        </span>
      </span>
      <span className="num t2 text-right text-[13px] whitespace-nowrap">
        {figures === null
          ? "—"
          : figures.cost === null
            ? t("providerUsage.used", { tokens: figures.tokens })
            : t("providerUsage.usedCost", {
                tokens: figures.tokens,
                cost: figures.cost,
              })}
      </span>
    </span>
  );
}
