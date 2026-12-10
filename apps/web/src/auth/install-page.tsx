import { handleSchema } from "@felis/shared";
import { type FormEvent, type ReactNode, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { i18n } from "../i18n/i18n.ts";
import { ApiError } from "../lib/api.ts";
import { Steps } from "../onboarding/onboarding-layout.tsx";
import { AvatarCropDialog } from "../settings/avatar-crop-dialog.tsx";
import type { CropRect } from "../settings/crop.ts";
import { uploadAvatar } from "../settings/upload-avatar.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { AccountPhoto } from "./account-photo.tsx";
import { createAccount } from "./actions.ts";
import { AuthLayout } from "./auth-layout.tsx";
import { InvalidLink } from "./invalid-link.tsx";
import { finishWithPassword } from "./password-actions.ts";
import { checkNewPassword, NewPasswordFields } from "./password-fields.tsx";

function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t("auth:errors.generic");
}

function Welcome({ onStart }: { onStart: () => void }) {
  const { t } = useTranslation("auth");
  const secure = window.isSecureContext;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="mono break-all">{window.location.origin}</span>
        {secure ? (
          <span className="chip">
            <span className="dot" />
            {t("install.welcome.secure")}
          </span>
        ) : (
          <span className="chip text-warn">
            <span className="dot warn" />
            {t("install.welcome.insecure")}
          </span>
        )}
      </div>
      {secure ? null : (
        <p role="alert" className="text-sm text-warn">
          <Trans
            ns="auth"
            i18nKey="install.welcome.httpsWarning"
            components={{ code: <code className="mono" /> }}
          />
        </p>
      )}
      <Button variant="accent" size="lg" className="w-full" onClick={onStart}>
        {t("install.welcome.start")}
      </Button>
    </>
  );
}

function AccountFields({
  displayName,
  handle,
  photo,
  onDisplayName,
  onHandle,
}: {
  displayName: string;
  handle: string;
  /** The photo button, beside the display name. */
  photo: ReactNode;
  onDisplayName: (value: string) => void;
  onHandle: (value: string) => void;
}) {
  const { t } = useTranslation("auth");
  return (
    <>
      <div className="flex items-start gap-3.5">
        {photo}
        <label htmlFor="install-display-name" className="field label flex-1">
          {t("fields.displayName")}
          <Input
            id="install-display-name"
            value={displayName}
            onChange={(event) => onDisplayName(event.target.value)}
            autoComplete="nickname"
            maxLength={64}
          />
        </label>
      </div>
      <label htmlFor="install-handle" className="field label">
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
          className="mono"
        />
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
      <Button
        variant="accent"
        size="lg"
        className="w-full"
        onClick={() => window.location.assign("/welcome")}
      >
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

function IdentityFields({
  photo,
  onPhoto,
  ...fields
}: {
  displayName: string;
  handle: string;
  photo: { file: File; area: CropRect } | undefined;
  onDisplayName: (value: string) => void;
  onHandle: (value: string) => void;
  onPhoto: (photo: { file: File; area: CropRect } | undefined) => void;
}) {
  return (
    <AccountFields
      {...fields}
      photo={
        <PhotoField
          displayName={fields.displayName}
          handle={fields.handle}
          photo={photo}
          onPhoto={onPhoto}
        />
      }
    />
  );
}

function SubmitRow({
  error,
  busy,
}: {
  error: string | undefined;
  busy: boolean;
}) {
  const { t } = useTranslation("auth");
  return (
    <>
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="accent"
        size="lg"
        className="w-full"
        disabled={busy}
      >
        {busy ? t("install.passwordSubmitBusy") : t("install.passwordSubmit")}
      </Button>
    </>
  );
}

function AccountStep({ token }: { token: string }) {
  const { t } = useTranslation("auth");
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [photo, setPhoto] = useState<{ file: File; area: CropRect }>();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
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
    const invalid = checkNewPassword(password, confirmation);
    if (invalid !== undefined) return setError(invalid);
    setBusy(true);
    setError(undefined);
    try {
      const { context } = await createAccount({
        token,
        handle,
        displayName: name,
      });
      await finishWithPassword(context, password);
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
    <form onSubmit={submit} className="flex flex-col gap-5">
      <IdentityFields
        displayName={displayName}
        handle={handle}
        photo={photo}
        onDisplayName={setDisplayName}
        onHandle={setHandle}
        onPhoto={setPhoto}
      />
      <NewPasswordFields
        idPrefix="install"
        password={password}
        confirmation={confirmation}
        onPassword={setPassword}
        onConfirmation={setConfirmation}
      />
      <SubmitRow error={error} busy={busy} />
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
        <>
          <Steps step={1} />
          <AccountStep token={token} />
        </>
      )}
    </AuthLayout>
  );
}
