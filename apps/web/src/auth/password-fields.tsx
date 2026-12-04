import { Input } from "../ui/input.tsx";

export const passwordHint = "Au moins 10 caractères. Une phrase marche bien.";

/** A new password, typed twice. Returns an error message, or nothing. */
export function checkNewPassword(
  password: string,
  confirmation: string,
): string | undefined {
  if (password.length < 10)
    return "Choisissez un mot de passe d’au moins 10 caractères.";
  if (password.length > 128)
    return "Le mot de passe doit faire au plus 128 caractères.";
  if (password !== confirmation)
    return "Les deux mots de passe ne sont pas identiques.";
  return undefined;
}

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "new-password" | "current-password";
  hint?: string;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-semibold">
      {label}
      <Input
        id={id}
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        maxLength={128}
        {...(hint === undefined ? {} : { "aria-describedby": `${id}-hint` })}
        className="font-normal"
      />
      {hint === undefined ? null : (
        <span id={`${id}-hint`} className="text-xs font-normal text-muted">
          {hint}
        </span>
      )}
    </label>
  );
}

/** Password and confirmation, for a new password. */
export function NewPasswordFields({
  idPrefix,
  password,
  confirmation,
  onPassword,
  onConfirmation,
}: {
  idPrefix: string;
  password: string;
  confirmation: string;
  onPassword: (value: string) => void;
  onConfirmation: (value: string) => void;
}) {
  return (
    <>
      <PasswordInput
        id={`${idPrefix}-password`}
        label="Mot de passe"
        value={password}
        onChange={onPassword}
        autoComplete="new-password"
        hint={passwordHint}
      />
      <PasswordInput
        id={`${idPrefix}-confirmation`}
        label="Confirmation"
        value={confirmation}
        onChange={onConfirmation}
        autoComplete="new-password"
      />
    </>
  );
}
