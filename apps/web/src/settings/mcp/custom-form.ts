import {
  type McpRemoteConfig,
  type McpServerConfig,
  mcpServerConfigSchema,
  mcpServerNameSchema,
  type RegistryDraft,
} from "@chagent/shared";

export type CustomFormState = {
  title: string;
  kind: "remote" | "local";
  url: string;
  auth: "none" | "oauth" | "header";
  clientId: string;
  clientSecret: string;
  headerName: string;
  headerValue: string;
  command: string;
  args: string;
  env: string;
};

export const emptyCustomForm: CustomFormState = {
  title: "",
  kind: "remote",
  url: "",
  auth: "none",
  clientId: "",
  clientSecret: "",
  headerName: "",
  headerValue: "",
  command: "",
  args: "",
  env: "",
};

/** The technical name derived from a free title: lowercase, digits, dashes. */
export function deriveMcpName(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+/, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32)
    .replace(/-$/, "");
}

/** Splits arguments on spaces, keeping quoted groups together. */
export function splitArgs(input: string): string[] {
  const args: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let started = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input.charAt(index);
    if (quote !== null) {
      if (char === quote) quote = null;
      else if (char === "\\" && quote === '"' && index + 1 < input.length) {
        current += input.charAt(index + 1);
        index += 1;
      } else current += char;
      started = true;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) {
      if (started) {
        args.push(current);
        current = "";
        started = false;
      }
    } else {
      current += char;
      started = true;
    }
  }
  if (started) args.push(current);
  return args;
}

/** An argument written back so that `splitArgs` reads it as one. */
function quoted(arg: string): string {
  if (arg !== "" && !/[\s"']/.test(arg)) return arg;
  return `"${arg.replace(/["\\]/g, "\\$&")}"`;
}

/** Reads `KEY=value` lines; blank lines and `#` comments are ignored. */
export function parseEnv(text: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const equals = trimmed.indexOf("=");
    if (equals <= 0) continue;
    env[trimmed.slice(0, equals).trim()] = trimmed.slice(equals + 1);
  }
  return env;
}

/** Fills the form from a registry draft, when the catalog picked one. */
export function draftToForm(draft: RegistryDraft | undefined): CustomFormState {
  if (draft === undefined) return { ...emptyCustomForm };
  const form: CustomFormState = {
    ...emptyCustomForm,
    title: draft.title,
    kind: draft.config.kind,
  };
  if (draft.config.kind === "remote") {
    form.url = draft.config.url;
    form.auth = draft.config.oauth === undefined ? "none" : "oauth";
    form.clientId = draft.config.oauth?.clientId ?? "";
    form.clientSecret = draft.config.oauth?.clientSecret ?? "";
  } else {
    form.command = draft.config.command;
    form.args = draft.config.args.map(quoted).join(" ");
    // A variable the draft asks for has its own field: not twice.
    const asked = new Set(draft.fields.map((field) => field.key));
    form.env = Object.entries(draft.config.env)
      .filter(([key]) => !asked.has(key))
      .map(([key, value]) => `${key}=${value}`)
      .join("\n");
  }
  return form;
}

/** Values already present in the draft, one per field it asks for. */
export function draftFieldValues(
  draft: RegistryDraft | undefined,
): Record<string, string> {
  if (draft === undefined) return {};
  const source =
    draft.config.kind === "local" ? draft.config.env : draft.config.headers;
  return Object.fromEntries(
    draft.fields.map((field) => [field.key, source[field.key] ?? ""]),
  );
}

/** Whether the form has everything needed to create the server. */
export function isFormReady(
  form: CustomFormState,
  fieldValues: Record<string, string>,
  draft: RegistryDraft | undefined,
): boolean {
  const missing =
    draft?.fields.some(
      (field) => field.required && (fieldValues[field.key] ?? "") === "",
    ) ?? false;
  return (
    form.title.trim() !== "" &&
    mcpServerNameSchema.safeParse(deriveMcpName(form.title)).success &&
    mcpServerConfigSchema.safeParse(buildMcpConfig(form, fieldValues))
      .success &&
    !missing
  );
}

/** Turns the form into the configuration stored for the server. */
export function buildMcpConfig(
  form: CustomFormState,
  fieldValues: Record<string, string> = {},
): McpServerConfig {
  const extra = Object.fromEntries(
    Object.entries(fieldValues).filter(([, value]) => value !== ""),
  );
  if (form.kind === "local") {
    return {
      kind: "local",
      command: form.command.trim(),
      args: splitArgs(form.args),
      env: { ...parseEnv(form.env), ...extra },
    };
  }
  const headers: Record<string, string> = { ...extra };
  if (
    form.auth === "header" &&
    form.headerName.trim() !== "" &&
    form.headerValue !== ""
  ) {
    headers[form.headerName.trim()] = form.headerValue;
  }
  const config: McpRemoteConfig = {
    kind: "remote",
    url: form.url.trim(),
    headers,
  };
  if (form.auth === "oauth") {
    const oauth: NonNullable<McpRemoteConfig["oauth"]> = {};
    if (form.clientId.trim() !== "") oauth.clientId = form.clientId.trim();
    if (form.clientSecret !== "") oauth.clientSecret = form.clientSecret;
    config.oauth = oauth;
  }
  return config;
}
