import {
  mcpServerNameSchema,
  type RegistryDraft,
  type RegistryDraftField,
  registryDraftSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/database.ts";
import { mcpRegistry } from "../db/mcp-schema.ts";
import { AppError } from "../errors.ts";

const headerSchema = z.object({
  name: z.string().min(1),
  isRequired: z.boolean().optional(),
  isSecret: z.boolean().optional(),
  description: z.string().optional(),
  value: z.string().optional(),
});

const environmentVariableSchema = z.object({
  name: z.string().min(1),
  isRequired: z.boolean().optional(),
  isSecret: z.boolean().optional(),
  description: z.string().optional(),
  default: z.string().optional(),
});

const remoteSchema = z.object({
  type: z.string(),
  url: z.string(),
  headers: z.array(headerSchema).optional(),
});

const packageSchema = z.object({
  registryType: z.string(),
  identifier: z.string(),
  version: z.string().optional(),
  transport: z.object({ type: z.string() }).optional(),
  environmentVariables: z.array(environmentVariableSchema).optional(),
});

const serverSchema = z.object({
  name: z.string().min(1),
  title: z.string().optional(),
  remotes: z.array(remoteSchema).optional(),
  packages: z.array(packageSchema).optional(),
});

type RegistryRemote = z.infer<typeof remoteSchema>;
type RegistryPackage = z.infer<typeof packageSchema>;
type DraftBody = Pick<RegistryDraft, "config" | "fields">;

function notFound(): AppError {
  return new AppError("NOT_FOUND", "api:errors.notFound");
}

function field(
  key: string,
  required: boolean | undefined,
  secret: boolean | undefined,
  description: string | undefined,
): RegistryDraftField {
  return {
    key,
    required: required ?? false,
    secret: secret ?? false,
    description: description ?? "",
  };
}

function remoteBody(remote: RegistryRemote): DraftBody {
  const headers: Record<string, string> = {};
  const fields: RegistryDraftField[] = [];
  for (const header of remote.headers ?? []) {
    headers[header.name] = header.value ?? "";
    fields.push(
      field(
        header.name,
        header.isRequired,
        header.isSecret,
        header.description,
      ),
    );
  }
  return {
    config: { kind: "remote", url: remote.url, headers },
    fields,
  };
}

function safePart(value: string): boolean {
  return !value.startsWith("-") && !value.includes(" ");
}

function packageArgs(
  registryType: string,
  identifier: string,
  version: string | undefined,
): string[] {
  const spec = version ? `${identifier}@${version}` : identifier;
  return registryType === "npm" ? ["-y", spec] : [spec];
}

function localBody(pkg: RegistryPackage): DraftBody {
  if (!safePart(pkg.identifier)) throw notFound();
  if (pkg.version !== undefined && !safePart(pkg.version)) throw notFound();
  const env: Record<string, string> = {};
  const fields: RegistryDraftField[] = [];
  for (const variable of pkg.environmentVariables ?? []) {
    env[variable.name] = variable.default ?? "";
    fields.push(
      field(
        variable.name,
        variable.isRequired,
        variable.isSecret,
        variable.description,
      ),
    );
  }
  return {
    config: {
      kind: "local",
      command: pkg.registryType === "npm" ? "npx" : "uvx",
      args: packageArgs(pkg.registryType, pkg.identifier, pkg.version),
      env,
    },
    fields,
  };
}

function pickPackage(packages: RegistryPackage[]): RegistryPackage | undefined {
  const stdio = packages.filter((pkg) => pkg.transport?.type === "stdio");
  return (
    stdio.find((pkg) => pkg.registryType === "npm") ??
    stdio.find((pkg) => pkg.registryType === "pypi")
  );
}

function draftName(raw: string): string {
  const tail = raw.split("/").pop() ?? "";
  const slug = tail
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const name =
    /^[a-z]/.test(slug) && slug.length >= 2 ? slug : `mcp-${slug}`.slice(0, 32);
  const parsed = mcpServerNameSchema.safeParse(name);
  if (!parsed.success) throw notFound();
  return parsed.data;
}

/** The registry row turned into a draft the user can review and save. */
export function registryDraft(db: Database, name: string): RegistryDraft {
  const row = db
    .select()
    .from(mcpRegistry)
    .where(eq(mcpRegistry.name, name))
    .get();
  if (!row) throw notFound();
  const server = serverSchema.safeParse(row.server);
  if (!server.success) throw notFound();
  const remote = server.data.remotes?.find(
    (entry) => entry.type === "streamable-http" || entry.type === "sse",
  );
  const pkg = remote ? undefined : pickPackage(server.data.packages ?? []);
  const body = remote ? remoteBody(remote) : pkg ? localBody(pkg) : undefined;
  if (!body) throw notFound();
  const title = server.data.title ?? row.title ?? server.data.name;
  const parsed = registryDraftSchema.safeParse({
    name: draftName(row.name),
    title,
    config: body.config,
    fields: body.fields,
  });
  if (!parsed.success) throw notFound();
  return parsed.data;
}
