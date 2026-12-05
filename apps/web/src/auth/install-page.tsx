import { handleSchema } from "@chagent/shared";
import type { TFunction } from "i18next";
import { type FormEvent, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { AvatarCropDialog } from "../settings/avatar-crop-dialog.tsx";
import type { CropRect } from "../settings/crop.ts";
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

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t("auth:errors.generic");
}

function submitLabel(
  method: SignInMethod,
  busy: boolean,
  t: TFunction<"auth">,
): string {
  if (method === "password") {
    return busy ? t("install.passwordSubmitBusy") : t("install.passwordSubmit");
  }
  return busy ? t("install.passkeySubmitBusy") : t("install.passkeySubmit");
}

function Welcome({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation("auth");
  const secure = window.isSecureContext;
  return (
    <>
      <ul className="flex flex-col gap-1 text-sm text-muted">
        <li>{t("install.welcome.listAgents")}</li>
        <li>{t("install.welcome.listData")}</li>
        <li>{t("install.welcome.listSignIn")}</li>
      </ul>
      <p className="text-sm">
        {t("install.welcome.addressLabel")}{" "}
        <strong className="break-all">{window.location.origin}</strong>{" "}
        <span className={secure ? "text-ok" : "text-warn"}>
          {secure ? t("install.welcome.secure") : t("install.welcome.insecure")}
        </span>
      </p>
      {secure ? null : (
        <aside
          role="alert"
          className="rounded-sm border border-warn p-3 text-sm text-warn"
        >
          <Trans
            ns="auth"
            i18nKey="install.welcome.httpsWarning"
            components={{ code: <code className="font-mono" /> }}
          />
        </aside>
      )}
      <Button onClick={onStart}>{t("install.welcome.start")}</Button>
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
  const { t } = useTranslation("auth");
  return (
    <>
      <label
        htmlFor="install-display-name"
        className="flex flex-col gap-1 text-sm font-semibold"
      >
        {t("fields.displayName")}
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
        {t("fields.handle")}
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
          {t("install.handleHint")}
        </span>
      </label>
    </>
  );
}

/** The account exists: only the photo failed, and it can be added later. */
function PhotoFailed({ error }: { error: string }) {
  const { t } = useTranslation("auth");
  return (
    <>
      <p role="alert" className="text-sm text-danger">
        {t("install.photoFailed", { error })}
      </p>
      <Button onClick={() => window.location.assign("/welcome")}>
        {t("install.continueWithoutPhoto")}
      </Button>
    </>
  );
}

function PhotoField({
  displayName,
  handle,
  photo,
  onPhoto,
}: {
  displayName: string;
  handle: string;
  photo: { file: File; area: CropRect } | undefined;
  onPhoto: (photo: { file: File; area: CropRect } | undefined) => void;
}) {
  const [pending, setPending] = useState<File>();
  return (
    <>
      <AccountPhoto
        displayName={displayName}
        handle={handle}
        file={photo?.file}
        onFile={setPending}
      />
      {pending === undefined ? null : (
        <AvatarCropDialog
          file={pending}
          onConfirm={(area) => {
            onPhoto({ file: pending, area });
            setPending(undefined);
          }}
          onCancel={() => setPending(undefined)}
        />
      )}
    </>
  );
}

function AccountStep({ token }: { token: string }) {
  const { t } = useTranslation("auth");
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [photo, setPhoto] = useState<{ file: File; area: CropRect }>();
  const [credential, setCredential] = useCredential();
  const [created, setCreated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = displayName.trim();
    if (name.length === 0 || name.length > 64) {
      setError(t("install.displayNameError"));
      return;
    }
    if (!handleSchema.safeParse(handle).success) {
      setError(t("install.handleHint"));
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
      await finishRegistration(context, credential, t("install.passkeyName"));
      setCreated(true);
      if (photo !== undefined) await uploadAvatar(photo.file, photo.area);
      window.location.assign("/welcome");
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
      <PhotoField
        displayName={displayName}
        handle={handle}
        photo={photo}
        onPhoto={setPhoto}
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
        {submitLabel(credential.method, busy, t)}
      </Button>
      {credential.method === "passkey" ? (
        <p className="text-xs text-muted">{t("install.passkeyPrompt")}</p>
      ) : null}
    </form>
  );
}

export function InstallPage({ token }: { token: string | null }) {
  const { t } = useTranslation("auth");
  const [step, setStep] = useState<"welcome" | "account">("welcome");
  if (token === null) return <InvalidLink purpose="setup" />;
  return (
    <AuthLayout
      title={
        step === "welcome"
          ? t("install.welcomeTitle")
          : t("install.accountTitle")
      }
    >
      {step === "welcome" ? (
        <Welcome onStart={() => setStep("account")} />
      ) : (
        <AccountStep token={token} />
      )}
    </AuthLayout>
  );
}
