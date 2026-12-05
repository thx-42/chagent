import type { Locale, SkillFile } from "@chagent/shared";
import type { ComputerAccess } from "../computers/access.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { shellQuote } from "./script-check.ts";

type Target = { computers: ComputerAccess; agentId: string; name: string };

/** Copies a skill's files into a computer; returns the folder they are in. */
async function copy(
  { computers, agentId, name }: Target,
  files: SkillFile[],
): Promise<string> {
  const folder = `skills/${name}`;
  // A file dropped by a newer version must not stay behind.
  const cleared = await computers.exec(agentId, {
    command: `rm -rf -- ${shellQuote(folder)}`,
    timeoutMs: 30_000,
  });
  if (cleared.exitCode !== 0) {
    throw new AppError("SKILL_INSTALL_FAILED", "skills:errors.installFailed", {
      params: { folder, detail: cleared.stderr },
    });
  }
  for (const { path, content } of files) {
    await computers.writeFile(agentId, { path: `${folder}/${path}`, content });
  }
  const scripts = files
    .filter((file) => file.content.startsWith("#!"))
    .map((file) => shellQuote(`./${folder}/${file.path}`));
  if (scripts.length === 0) return folder;
  const marked = await computers.exec(agentId, {
    command: `chmod +x ${scripts.join(" ")}`,
    timeoutMs: 30_000,
  });
  if (marked.exitCode !== 0) {
    throw new AppError("SKILL_INSTALL_FAILED", "skills:errors.installFailed", {
      params: { folder, detail: marked.stderr },
    });
  }
  return folder;
}

/** What the agent reads after a skill's body: where its files are. */
export async function installSkill(
  target: Target | undefined,
  files: SkillFile[],
  locale: Locale,
): Promise<string> {
  if (files.length === 0) return "";
  const list = files.map((file) => file.path).join(", ");
  if (!target) {
    return translate(locale, "skills:model.filesUnavailable", { files: list });
  }
  const folder = await copy(target, files);
  return translate(locale, "skills:model.filesInstalled", {
    folder,
    files: list,
  });
}
