/** A better-auth error is a plain object, not an Error instance. */
export type AuthFailure = {
  code?: string | undefined;
  message?: string | undefined;
  status: number;
};

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Handle ou mot de passe incorrect.",
  INVALID_PASSWORD: "Mot de passe incorrect.",
  PASSWORD_TOO_SHORT: "Le mot de passe doit faire au moins 10 caractères.",
  PASSWORD_TOO_LONG: "Le mot de passe doit faire au plus 128 caractères.",
  INVALID_CODE: "Code incorrect. Vérifiez l’heure de votre téléphone.",
  INVALID_BACKUP_CODE: "Code de secours incorrect ou déjà utilisé.",
  INVALID_TWO_FACTOR_COOKIE:
    "La connexion a expiré. Saisissez à nouveau votre mot de passe.",
  ACCOUNT_TEMPORARILY_LOCKED:
    "Trop de codes incorrects : le compte est bloqué quelques minutes.",
  TOTP_ALREADY_ENABLED: "La double authentification est déjà activée.",
  USER_ALREADY_HAS_PASSWORD:
    "Ce compte a déjà un mot de passe : changez-le plutôt.",
};

/** Better Auth answers in English: the user reads French. */
export function authMessage(failure: AuthFailure, fallback: string): string {
  if (failure.status === 429) {
    return "Trop d’essais. Attendez une minute, puis réessayez.";
  }
  const known = failure.code === undefined ? undefined : messages[failure.code];
  return known ?? fallback;
}
