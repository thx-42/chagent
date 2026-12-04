import { AuthLayout } from "./auth-layout.tsx";

/** Explains an unusable setup or recovery link, with the command to get a new one. */
export function InvalidLink({ purpose }: { purpose: "setup" | "recovery" }) {
  const isSetup = purpose === "setup";
  return (
    <AuthLayout
      title={
        isSetup
          ? "Lien d’installation inutilisable"
          : "Lien de récupération inutilisable"
      }
    >
      <div role="alert" className="flex flex-col gap-3 text-sm">
        <p>
          {isSetup
            ? "Ce lien d’installation a déjà été utilisé ou a expiré. Il est à usage unique et valable 24 heures."
            : "Ce lien de récupération a déjà été utilisé ou a expiré. Il est à usage unique et valable 30 minutes."}
        </p>
        <p className="text-muted">
          {isSetup
            ? "Redémarrez le conteneur pour obtenir un nouveau lien dans son journal :"
            : "Générez-en un nouveau depuis le serveur :"}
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
