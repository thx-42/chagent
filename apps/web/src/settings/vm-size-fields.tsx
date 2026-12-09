import type { VmAccount } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { currentLocale } from "../i18n/i18n.ts";
import { errorText } from "./errors.ts";
import {
  hasRegions,
  priceNoteOf,
  regionsOf,
  type SizeRow,
  sizeRows,
} from "./vm-model.ts";
import { useVmSizes } from "./vm-queries.ts";

export type SizeChoice = { region: string; size: string };

function useSizeLabel() {
  const { t } = useTranslation("settings");
  return (row: SizeRow) =>
    t("vm.sizeLine", {
      id: row.id,
      cores: row.cores,
      memory: row.memoryGb,
      disk: row.diskGb,
      monthly: row.monthly,
      hourly: row.hourly,
    }) + (row.arm ? ` · ${t("vm.arm")}` : "");
}

/**
 * Region and size of an account, its sizes asked of the provider once the
 * account exists, each with its price (D-162, D-163, D-164).
 */
export function VmSizeFields({
  workspaceId,
  account,
  value,
  onChange,
}: {
  workspaceId: string;
  account: VmAccount;
  value: SizeChoice;
  onChange: (value: SizeChoice) => void;
}) {
  const { t } = useTranslation("settings");
  const label = useSizeLabel();
  const sizes = useVmSizes(workspaceId, account.id);
  if (sizes.isError) {
    return (
      <p role="alert" className="text-sm text-danger">
        {errorText(sizes.error)}
      </p>
    );
  }
  if (!sizes.isSuccess) {
    return <p className="t3 shimmer text-sm">{t("vm.loadingSizes")}</p>;
  }
  const regional = hasRegions(account.kind);
  const regions = regionsOf(sizes.data);
  const rows = sizeRows(
    sizes.data,
    regional && value.region !== "" ? value.region : null,
    currentLocale(),
  );
  return (
    <div className="flex flex-col gap-3">
      <div className={regional ? "grid grid-cols-[160px_1fr] gap-3" : ""}>
        {regional ? (
          <label className="field">
            <span className="label">{t("vm.region")}</span>
            <select
              value={value.region}
              onChange={(event) =>
                onChange({ region: event.target.value, size: "" })
              }
              className={fieldClass}
            >
              <option value="" />
              {regions.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="field">
          <span className="label">{t("vm.size")}</span>
          <select
            value={value.size}
            onChange={(event) =>
              onChange({ ...value, size: event.target.value })
            }
            className={fieldClass}
          >
            <option value="" />
            {rows.map((row) => (
              <option key={row.id} value={row.id}>
                {label(row)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="t3 text-xs">
        {t(`vm.priceNote.${priceNoteOf(account.kind)}`)}
      </p>
    </div>
  );
}
