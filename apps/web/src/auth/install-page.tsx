import { handleSchema } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { addThisDevicePasskey, createAccount } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import { InvalidLink } from "./invalid-link.tsx";

const handleHint =
  "Le handle fait 2 à 32 caractères : minuscules, chiffres ou tiret bas, et commence par une lettre.";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Une erreur est survenue. Vérifiez votre connexion, puis réessayez.";
}

function Welcome({ onStart }: { onStart: () => void }) {
  const secure = window.isSecureContext;
  return (
    <>
      <ul className="flex flex-col gap-1 text-sm text-muted">
        <li>Tes agents, dans tes salons.</li>
        <li>Tes données restent chez toi.</li>
        <li>Une passkey, aucun mot de passe.</li>
      </ul>
      <p className="text-sm">
        Adresse publique :{" "}
        <strong className="break-all">{window.location.origin}</strong>{" "}
        <span className={secure ? "text-ok" : "text-warn"}>
          {secure ? "✓ sécurisée" : "⚠ non sécurisée"}
        </span>
      </p>
      {secure ? null : (
        <aside
          role="alert"
          className="rounded-sm border border-warn p-3 text-sm text-warn"
        >
          Cette adresse n’utilise pas HTTPS : les passkeys ne fonctionneront
          qu’en HTTPS ou sur <code className="font-mono">localhost</code>.
          Exposez votre instance en HTTPS avant de continuer.
        </aside>
      )}
      <Button onClick={onStart}>Commencer</Button>
    </>
  );
}

function AccountStep({ token }: { token: string }) {
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = displayName.trim();
    if (name.length === 0 || name.length > 64) {
      setError("Indiquez un pseudo de 1 à 64 caractères.");
      return;
    }
    if (!handleSchema.safeParse(handle).success) {
      setError(handleHint);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const { context } = await createAccount({
        token,
        handle,
        displayName: name,
      });
      await addThisDevicePasskey(context, "Passkey principale");
      window.location.assign("/bienvenue");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label
        htmlFor="install-display-name"
        className="flex flex-col gap-1 text-sm font-semibold"
      >
        Pseudo
        <Input
          id="install-display-name"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          autoComplete="nickname"
          maxLength={64}
          className="font-normal"
        />
      </label>
      <label
        htmlFor="install-handle"
        className="flex flex-col gap-1 text-sm font-semibold"
      >
        @handle
        <Input
          id="install-handle"
          value={handle}
          onChange={(event) =>
            setHandle(event.target.value.replace(/^@/, "").toLowerCase())
          }
          autoComplete="off"
          spellCheck={false}
          maxLength={32}
          aria-describedby="handle-hint"
          className="font-normal"
        />
        <span id="handle-hint" className="text-xs font-normal text-muted">
          {handleHint}
        </span>
      </label>
      <div className="flex items-center gap-3 rounded-md border border-line bg-sunken p-3">
        <CatAvatar
          seed={handle.length > 0 ? `@${handle}` : "chagent"}
          kind="human"
          size={48}
        />
        <div className="text-sm">
          <p className="font-semibold">{displayName.trim() || "Ton pseudo"}</p>
          <p className="text-muted">@{handle || "handle"}</p>
        </div>
      </div>
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? "Création de la passkey…" : "Créer ma passkey"}
      </Button>
      <p className="text-xs text-muted">
        Votre appareil va vous demander d’enregistrer une passkey (Face ID,
        empreinte ou clé de sécurité). Aucun mot de passe n’est demandé.
      </p>
    </form>
  );
}

export function InstallPage({ token }: { token: string | null }) {
  const [step, setStep] = useState<"welcome" | "account">("welcome");
  if (token === null) return <InvalidLink purpose="setup" />;
  return (
    <AuthLayout title={step === "welcome" ? "Bienvenue" : "Ton compte"}>
      {step === "welcome" ? (
        <Welcome onStart={() => setStep("account")} />
      ) : (
        <AccountStep token={token} />
      )}
    </AuthLayout>
  );
}
