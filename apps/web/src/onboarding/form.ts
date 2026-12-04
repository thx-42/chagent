import {
  type CreateProvider,
  type CreateWorkspace,
  createProviderSchema,
  createWorkspaceSchema,
  graphemes,
  type ProviderPreset,
} from "@chagent/shared";

/** Time zones offered by the picker, UTC first then alphabetical. */
export function timeZones(): string[] {
  return ["UTC", ...Intl.supportedValuesOf("timeZone")];
}

/** The browser's time zone, or UTC when it is not in the supported list. */
export function detectedTimeZone(): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return timeZones().includes(zone) ? zone : "UTC";
}

/** A letter or emoji standing for the workspace in the rail. */
export function defaultIcon(name: string): string {
  const first = Array.from(name.trim())[0];
  return first === undefined ? "·" : first.toUpperCase();
}

/** Keeps one character in the icon field: the latest one typed. */
export function iconInput(value: string): string {
  return graphemes(value.trim()).at(-1) ?? "";
}

/** Validates the workspace form with the shared schema before sending it. */
export function buildWorkspaceBody(input: {
  name: string;
  icon: string;
  locale: string;
  timezone: string;
}): CreateWorkspace {
  const parsed = createWorkspaceSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(
      "Vérifiez le nom, l’icône, la langue et le fuseau horaire, puis réessayez.",
    );
  }
  return parsed.data;
}

/** Validates a provider form; the key never leaves this request body. */
export function buildProviderBody(input: {
  preset: ProviderPreset;
  baseUrl: string;
  apiKey: string;
}): CreateProvider {
  const baseUrl = input.baseUrl.trim();
  const withBaseUrl = input.preset === "openai-compatible" && baseUrl !== "";
  const parsed = createProviderSchema.safeParse({
    preset: input.preset,
    apiKey: input.apiKey.trim(),
    ...(withBaseUrl ? { baseUrl } : {}),
  });
  if (!parsed.success) {
    const baseUrlIssue = parsed.error.issues.some(
      (issue) => issue.path[0] === "baseUrl",
    );
    throw new Error(
      baseUrlIssue
        ? "Indiquez une adresse de base valide (https…) puis réessayez."
        : "Collez une clé API valide, puis réessayez.",
    );
  }
  return parsed.data;
}
