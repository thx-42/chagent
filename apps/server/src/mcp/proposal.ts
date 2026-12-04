import {
  defaultLocale,
  type Locale,
  type McpCard,
  type McpCardField,
  mcpCardSchema,
} from "@chagent/shared";
import { z } from "zod";
import { perLocale, translate } from "../i18n/i18n.ts";
import { serverNameBase } from "./import.ts";
import { findOfficial, type Official, officials } from "./officials.ts";

const variable = z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,127}$/);

function buildInput(locale: Locale) {
  const text = (key: string) =>
    translate(locale, `runs:tools.mcp.${key}` as "runs:tools.mcp.title");
  return z.object({
    title: z.string().min(1).max(80).describe(text("title")),
    reason: z.string().max(280).optional().describe(text("reason")),
    official: z
      .enum(officials.map((official) => official.id) as [string, ...string[]])
      .optional()
      .describe(text("official")),
    remote: z
      .object({
        url: z.url({ protocol: /^https?$/ }),
        auth: z.enum(["oauth", "none", "header"]).describe(text("auth")),
        header: z
          .object({
            name: variable,
            prefix: z.string().max(40).optional(),
            label: z.string().min(1).max(80),
          })
          .optional(),
      })
      .optional()
      .describe(text("remote")),
    local: z
      .object({
        command: z.string().min(1).max(200),
        args: z.array(z.string().max(2000)).max(64).optional(),
        env: z
          .array(
            z.object({
              name: variable,
              label: z.string().min(1).max(80),
              secret: z.boolean(),
            }),
          )
          .max(8)
          .optional(),
      })
      .optional()
      .describe(text("local")),
    guide: z.string().max(4000).optional().describe(text("guide")),
  });
}

/** The `propose_mcp_server` input, described in the model's language. */
export const proposeMcpInputs = perLocale(buildInput);

type Input = z.infer<ReturnType<typeof buildInput>>;

export type ProposedMcp = { card: McpCard } | { problem: string };

function officialFields(official: Official, locale: Locale): McpCardField[] {
  const field = (key: "token" | "clientId" | "clientSecret") => ({
    key,
    label: translate(locale, `mcp:fields.${key}`),
    secret: key !== "clientId",
  });
  if (official.needs === "token-or-client") return [field("token")];
  if (official.needs === "client") {
    return [field("clientId"), field("clientSecret")];
  }
  return [];
}

function remoteParts(remote: NonNullable<Input["remote"]>) {
  const { url, auth, header } = remote;
  const config = {
    kind: "remote" as const,
    url,
    headers: {},
    ...(auth === "oauth" && { oauth: {} }),
  };
  const fields: McpCardField[] =
    auth === "header" && header
      ? [
          {
            key: header.name,
            label: header.label,
            secret: true,
            ...(header.prefix && { prefix: header.prefix }),
          },
        ]
      : [];
  return { config, fields };
}

function localParts(local: NonNullable<Input["local"]>) {
  const config = {
    kind: "local" as const,
    command: local.command,
    args: local.args ?? [],
    env: {},
  };
  const fields = (local.env ?? []).map(({ name, label, secret }) => ({
    key: name,
    label,
    secret,
  }));
  return { config, fields };
}

function build(input: Input, locale: Locale): McpCard | undefined {
  const { title, reason, official, remote, local, guide } = input;
  const base = {
    kind: "mcp" as const,
    title,
    ...(reason && { reason }),
    ...(guide && { guide }),
  };
  const found = official ? findOfficial(official) : undefined;
  if (found) {
    return {
      ...base,
      official: found.id,
      fields: officialFields(found, locale),
    };
  }
  const parts = remote ? remoteParts(remote) : local && localParts(local);
  if (!parts) return undefined;
  const server = { name: serverNameBase(title), config: parts.config };
  return { ...base, server, fields: parts.fields };
}

/** A `propose_mcp_server` call as the card a human reviews, or what is wrong. */
export function proposedMcp(input: unknown, locale: Locale): ProposedMcp {
  const parsed = proposeMcpInputs[defaultLocale].safeParse(input);
  if (!parsed.success) return { problem: z.prettifyError(parsed.error) };
  const given = [parsed.data.official, parsed.data.remote, parsed.data.local];
  if (given.filter(Boolean).length !== 1) {
    return { problem: translate(locale, "runs:model.mcpOneSource") };
  }
  // A reference would send another secret of the vault to this server.
  if (JSON.stringify(parsed.data).includes("{{")) {
    return { problem: translate(locale, "runs:model.mcpNoReference") };
  }
  const card = mcpCardSchema.safeParse(build(parsed.data, locale));
  return card.success
    ? { card: card.data }
    : { problem: z.prettifyError(card.error) };
}

/** What to tell a model whose proposal cannot become a card, if so. */
export function proposalRefusal(
  input: unknown,
  locale: Locale,
): string | undefined {
  const proposed = proposedMcp(input, locale);
  return "problem" in proposed
    ? translate(locale, "runs:model.mcpRefused", proposed)
    : undefined;
}
