import type { ProviderUsage } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { currentLocale } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { errorText } from "./errors.ts";
import { LimitField } from "./limit-field.tsx";
import {
  compactTokens,
  dollars,
  estimateDollars,
  fieldText,
  monthTokens,
  parseAmount,
  parseWhole,
} from "./limits-model.ts";
import { useSetProviderLimits } from "./limits-queries.ts";
import { percent } from "./resources-model.ts";

type Props = {
  workspaceId: string;
  usage: ProviderUsage;
  /** A subscription has only its tokens: no price (D-138). */
  subscription: boolean;
  canEdit: boolean;
};

function Field(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation("settings");
  return <LimitField {...props} placeholder={t("providerUsage.none")} />;
}

function UsageForm({ onDone, ...props }: Props & { onDone: () => void }) {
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

/** The month's tokens against the cap, with the estimate in dollars, as in the board. */
export function ProviderUsageLine(props: Props) {
  const { t } = useTranslation("settings");
  const locale = currentLocale();
  const [editing, setEditing] = useState(false);
  const { usage } = props;
  if (editing) return <UsageForm {...props} onDone={() => setEditing(false)} />;
  const used = monthTokens(usage);
  const cost = estimateDollars(usage);
  const tokens = compactTokens(used, locale);
  const cap = usage.monthlyTokenCap;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="t3 text-xs">{t("providerUsage.month")}</span>
      <span className="num w-36 flex-none">
        {cap === null
          ? t("providerUsage.noCap")
          : t("providerUsage.cap", { value: compactTokens(cap, locale) })}
      </span>
      <span className="grow">
        <span className="bar block h-1">
          <i style={{ width: `${cap === null ? 0 : percent(used, cap)}%` }} />
        </span>
      </span>
      <span className="num t2 text-right">
        {cost === null
          ? t("providerUsage.used", { tokens })
          : t("providerUsage.usedCost", {
              tokens,
              cost: dollars(cost, locale),
            })}
      </span>
      {props.canEdit ? (
        <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
          {t("providerUsage.edit")}
        </Button>
      ) : null}
    </div>
  );
}
