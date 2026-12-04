import type { ApplyMcpCard, McpCard, McpServerConfig } from "@chagent/shared";
import { AppError } from "../errors.ts";
import { formatVaultRef } from "../vault/refs.ts";
import {
  type ImportedSecret,
  isSecretVariable,
  secretNameFor,
  uniqueName,
} from "./import.ts";
import { findOfficial, officialServers } from "./officials.ts";
import type { NewMcpServer } from "./store.ts";

type Values = ApplyMcpCard["values"];

export type CardServers = {
  /** What to add to the workspace. */
  fresh: NewMcpServer[];
  /** Every server the card is about, including those already there. */
  names: string[];
};

/** What the human typed for each field; a missing one is a 400. */
function typed(card: McpCard, values: Values): Map<string, string> {
  return new Map(
    card.fields.map((field) => {
      const value = values[field.key]?.trim();
      if (!value) {
        throw new AppError("MCP_OFFICIAL_INPUT", "mcp:errors.officialInput", {
          params: { name: card.title },
        });
      }
      return [field.key, `${field.prefix ?? ""}${value}`];
    }),
  );
}

function catalogEntry(
  card: McpCard,
  id: string,
  values: Values,
  taken: Set<string>,
): CardServers {
  const entry = findOfficial(id);
  if (!entry) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const names = entry.servers.map((server) => server.name);
  // Already there: accepting the card only lends it.
  if (names.every((name) => taken.has(name))) return { fresh: [], names };
  const input = Object.fromEntries(typed(card, values));
  const fresh = officialServers(id, input).filter(
    (server) => !taken.has(server.name),
  );
  return { fresh, names };
}

/** Puts each typed value in the config, the secret ones through the vault. */
function filled(
  card: McpCard,
  name: string,
  config: McpServerConfig,
  values: Values,
): NewMcpServer {
  const result = structuredClone(config);
  const target = result.kind === "local" ? result.env : result.headers;
  const secrets: ImportedSecret[] = [];
  const used = new Set<string>();
  const given = typed(card, values);
  for (const field of card.fields) {
    const value = given.get(field.key) ?? "";
    if (!field.secret && !isSecretVariable(field.key)) {
      target[field.key] = value;
      continue;
    }
    const secret = secretNameFor(name, field.key, used);
    secrets.push({ name: secret, value });
    target[field.key] = formatVaultRef(secret);
  }
  return { name, title: card.title, config: result, secrets };
}

/** The servers a card adds once a human accepted it with their values. */
export function serversOf(
  card: McpCard,
  values: Values,
  taken: Set<string>,
): CardServers {
  if (card.official) return catalogEntry(card, card.official, values, taken);
  if (!card.server) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const name = uniqueName(card.server.name, new Set(taken));
  const server = filled(card, name, card.server.config, values);
  return { fresh: [server], names: [name] };
}
