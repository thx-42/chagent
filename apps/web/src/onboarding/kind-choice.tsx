import { useTranslation } from "react-i18next";

const kinds = [
  { key: "workspace", personal: false },
  { key: "personal", personal: true },
] as const;

/** Whose the new agent is: this workspace's, or its creator's everywhere. */
export function KindChoice({
  personal,
  onChange,
}: {
  personal: boolean;
  onChange: (personal: boolean) => void;
}) {
  const { t } = useTranslation("onboarding");
  return (
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-semibold">
        {t("agent.kind.label")}
      </legend>
      {kinds.map((kind) => (
        <label
          key={kind.key}
          className="flex cursor-pointer flex-col gap-1 rounded-md border border-line p-3 has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="radio"
              name="agent-kind"
              checked={personal === kind.personal}
              onChange={() => onChange(kind.personal)}
            />
            {t(`agent.kind.${kind.key}.title`)}
          </span>
          <span className="text-xs text-muted">
            {t(`agent.kind.${kind.key}.text`)}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
