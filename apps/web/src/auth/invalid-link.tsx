import { useTranslation } from "react-i18next";
import { AuthLayout } from "./auth-layout.tsx";

/** Explains an unusable setup or recovery link, with the command to get a new one. */
export function InvalidLink({ purpose }: { purpose: "setup" | "recovery" }) {
  const { t } = useTranslation("auth");
  const isSetup = purpose === "setup";
  return (
    <AuthLayout
      title={
        isSetup ? t("invalidLink.setupTitle") : t("invalidLink.recoveryTitle")
      }
    >
      <div role="alert" className="flex flex-col gap-3 text-sm">
        <p>
          {isSetup ? t("invalidLink.setupText") : t("invalidLink.recoveryText")}
        </p>
        <p className="text-muted">
          {isSetup ? t("invalidLink.setupHint") : t("invalidLink.recoveryHint")}
        </p>
        <code className="overflow-x-auto rounded-sm border border-line bg-sunken p-2 font-mono text-xs">
          {isSetup
            ? "docker compose restart chagent && docker compose logs chagent"
            : "docker compose exec chagent pnpm admin:recovery-link"}
        </code>
      </div>
    </AuthLayout>
  );
}
