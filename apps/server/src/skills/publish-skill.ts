import {
  defaultLocale,
  type Locale,
  type SkillFile,
  skillFileLimits,
  skillFilePathSchema,
  skillNameSchema,
  skillSchema,
} from "@chagent/shared";
import { z } from "zod";
import type { ComputerAccess } from "../computers/access.ts";
import { AppError } from "../errors.ts";
import { type TextKey, type TextParams, translate } from "../i18n/i18n.ts";
import { plain, type ToolOutcome } from "../runs/tool-outcome.ts";
import { checkScript } from "./script-check.ts";
import { publishSkillFolder, skillExists } from "./skill-files.ts";

export const publishSkillName = "publish_skill";

export function publishSkillInputFor(locale: Locale) {
  const say = (key: TextKey) => translate(locale, key);
  const file = z.object({
    source: z.string().min(1).max(4096).describe(say("skills:model.source")),
    path: skillFilePathSchema.describe(say("skills:model.path")),
  });
  return z.object({
    name: skillNameSchema.describe(say("skills:model.newName")),
    description: z
      .string()
      .trim()
      .min(1)
      .max(1024)
      .describe(say("skills:model.newDescription")),
    body: z
      .string()
      .trim()
      .min(1)
      .max(50000)
      .describe(say("skills:model.newBody")),
    files: z.array(file).max(skillFileLimits.count).optional(),
    replace: z.boolean().optional().describe(say("skills:model.replace")),
  });
}

export const publishSkillInput = publishSkillInputFor(defaultLocale);

type Input = z.infer<typeof publishSkillInput>;

function refusal(key: TextKey, params: TextParams = {}): AppError {
  return new AppError("SKILL_PUBLISH_REFUSED", key, { params });
}

/** Every file has its place in the folder, and the Markdown speaks of it. */
function checkListing({ body, files = [] }: Input): void {
  const paths = files.map((file) => file.path);
  if (new Set(paths).size !== paths.length) {
    throw refusal("skills:publish.duplicate");
  }
  const silent = paths.filter((path) => !body.includes(path));
  if (silent.length > 0) {
    throw refusal("skills:publish.undocumented", { files: silent.join(", ") });
  }
}

type Where = {
  dataDir: string;
  workspaceId: string;
  agentMemberId: string;
  computers?: ComputerAccess | undefined;
};

/** Reads the files from the agent's computer, refusing scripts left rough. */
async function collect(where: Where, input: Input): Promise<SkillFile[]> {
  const wanted = input.files ?? [];
  if (wanted.length === 0) return [];
  const { computers, agentMemberId } = where;
  if (!computers) throw refusal("skills:publish.noComputer");
  const files: SkillFile[] = [];
  for (const { source, path } of wanted) {
    const read = await computers.readFile(agentMemberId, {
      path: source,
      maxBytes: skillFileLimits.bytes,
    });
    if (read.truncated || read.content.includes("\uFFFD")) {
      throw refusal("skills:publish.unreadable", { path: source });
    }
    await checkScript(computers, agentMemberId, {
      source,
      path,
      content: read.content,
    });
    files.push({ path, content: read.content });
  }
  return files;
}

async function publish(where: Where, input: Input): Promise<number> {
  const { dataDir, workspaceId } = where;
  checkListing(input);
  const exists = await skillExists(dataDir, workspaceId, input.name);
  if (exists && input.replace !== true) {
    throw refusal("skills:publish.exists", { name: input.name });
  }
  const files = await collect(where, input);
  const skill = skillSchema.parse({
    name: input.name,
    description: input.description,
    body: input.body,
  });
  await publishSkillFolder(dataDir, workspaceId, skill, files);
  return files.length;
}

/** Makes a skill of the workspace from what an agent has finished (D-083). */
export async function runPublishSkill(
  where: Where,
  raw: unknown,
  locale: Locale,
): Promise<ToolOutcome> {
  const parsed = publishSkillInputFor(locale).safeParse(raw);
  if (!parsed.success) {
    const detail = z.prettifyError(parsed.error);
    return plain(
      translate(locale, "skills:publish.malformed", { detail }),
      true,
    );
  }
  try {
    const count = await publish(where, parsed.data);
    const { name } = parsed.data;
    return plain(translate(locale, "skills:publish.done", { name, count }));
  } catch (error) {
    if (error instanceof AppError) return plain(error.messageIn(locale), true);
    throw error;
  }
}
