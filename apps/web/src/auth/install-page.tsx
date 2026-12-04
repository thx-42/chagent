import { handleSchema } from "@chagent/shared";
import { type FormEvent, useState } from "react";
import { ApiError } from "../lib/api.ts";
import { uploadAvatar } from "../settings/upload-avatar.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { AccountPhoto } from "./account-photo.tsx";
import { createAccount } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import {
  CredentialFields,
  credentialError,
  finishRegistration,
  useCredential,
} from "./credential.tsx";
import { InvalidLink } from "./invalid-link.tsx";
import type { SignInMethod } from "./sign-in-method.tsx";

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
        <li>Une passkey, ou un mot de passe avec double authentification.</li>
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
          qu’en HTTPS ou sur <code className="font-mono">localhost</code>, et un
          mot de passe passerait en clair. Exposez votre instance en HTTPS avant
          de continuer.
        </aside>
      )}
      <Button onClick={onStart}>Commencer</Button>
    </>
  );
}

function AccountFields({
  displayName,
  handle,
  onDisplayName,
  onHandle,
}: {
  displayName: string;
  handle: string;
  onDisplayName: (value: string) => void;
  onHandle: (value: string) => void;
}) {
  return (
    <>
      <label
        htmlFor="install-display-name"
        className="flex flex-col gap-1 text-sm font-semibold"
      >
        Pseudo
        <Input
          id="install-display-name"
          value={displayName}
          onChange={(event) => onDisplayName(event.target.value)}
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
            onHandle(event.target.value.replace(/^@/, "").toLowerCase())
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
    </>
  );
}

function submitLabel(method: SignInMethod, busy: boolean): string {
  if (method === "password")
    return busy ? "Création du compte…" : "Créer mon compte";
  return busy ? "Création de la passkey…" : "Créer ma passkey";
}

/** The account exists: only the photo failed, and it can be added later. */
function PhotoFailed({ error }: { error: string }) {
  return (
    <>
      <p role="alert" className="text-sm text-danger">
        Ton compte est créé, mais la photo n’a pas été enregistrée : {error}
      </p>
      <Button onClick={() => window.location.assign("/bienvenue")}>
        Continuer sans photo
      </Button>
    </>
  );
}

function AccountStep({ token }: { token: string }) {
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [photo, setPhoto] = useState<File>();
  const [credential, setCredential] = useCredential();
  const [created, setCreated] = useState(false);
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
    const invalid = credentialError(credential);
    if (invalid !== undefined) return setError(invalid);
    setBusy(true);
    setError(undefined);
    try {
      const { context } = await createAccount({
        token,
        handle,
        displayName: name,
      });
      await finishRegistration(context, credential, "Passkey principale");
      setCreated(true);
      if (photo !== undefined) await uploadAvatar(photo);
      window.location.assign("/bienvenue");
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  if (created && error !== undefined) return <PhotoFailed error={error} />;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <AccountFields
        displayName={displayName}
        handle={handle}
        onDisplayName={setDisplayName}
        onHandle={setHandle}
      />
      <AccountPhoto
        displayName={displayName}
        handle={handle}
        file={photo}
        onFile={setPhoto}
      />
      <CredentialFields
        idPrefix="install"
        credential={credential}
        onChange={setCredential}
      />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {submitLabel(credential.method, busy)}
      </Button>
      {credential.method === "passkey" ? (
        <p className="text-xs text-muted">
          Votre appareil va vous demander d’enregistrer une passkey (Face ID,
          empreinte ou clé de sécurité).
        </p>
      ) : null}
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
