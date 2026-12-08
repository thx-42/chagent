import { useTranslation } from "react-i18next";
import { VaultItemPicker } from "../safe/vault-item-picker.tsx";
import { Section } from "./new-project-dialog.tsx";

/** The Git key of a project: a vault reference, used only once a human allows a send (D-154). */
export function GitKeySection({
  workspaceId,
  credential,
  readOnly,
  onChange,
}: {
  workspaceId: string;
  credential: string;
  readOnly: boolean;
  onChange: (credential: string) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <Section title={t("settings.git")}>
      <div className="flex items-center gap-4 text-[13px]">
        <span className="t2 w-[120px] flex-none">{t("settings.access")}</span>
        <VaultItemPicker
          workspaceId={workspaceId}
          use="git"
          value={credential}
          onChange={onChange}
          label={t("form.credential")}
          disabled={readOnly}
          className="w-[320px]"
        />
      </div>
      <p className="t3 text-xs">{t("settings.keyUse")}</p>
    </Section>
  );
}
