import { useTranslation } from "react-i18next";
import { Icon } from "./ide/icons.tsx";
import { Section } from "./new-project-dialog.tsx";

const key = "M14 10a4 4 0 1 0-3.5 4L12 15.5h2v2h2v2h3v-3l-5-5.5z";
const cross = "M6 6l12 12M18 6L6 18";

/** The Git key of a project: a vault reference, used only once a human allows a send (D-154). */
export function GitKeySection({
  credential,
  readOnly,
  onChange,
}: {
  credential: string;
  readOnly: boolean;
  onChange: (credential: string) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <Section title={t("settings.git")}>
      <div className="flex items-center gap-4 text-[13px]">
        <span className="t2 w-[120px] flex-none">{t("settings.access")}</span>
        <label className="input flex h-8 w-[320px] items-center gap-2">
          <span className="t3 flex">
            <Icon d={key} size={14} />
          </span>
          <input
            aria-label={t("form.credential")}
            placeholder="{{vault:github-teo}}"
            value={credential}
            autoComplete="off"
            spellCheck={false}
            disabled={readOnly}
            onChange={(event) => onChange(event.target.value)}
            className="mono min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
          />
        </label>
        {readOnly || credential === "" ? null : (
          <button
            type="button"
            className="icon-btn size-[26px]"
            aria-label={t("settings.removeKey")}
            title={t("settings.removeKey")}
            onClick={() => onChange("")}
          >
            <Icon d={cross} size={13} />
          </button>
        )}
      </div>
      <p className="t3 text-xs">{t("settings.keyUse")}</p>
    </Section>
  );
}
