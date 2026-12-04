import { type Skill, skillSchema, skillSummarySchema } from "@chagent/shared";
import { parseDocument, stringify } from "yaml";
import { AppError } from "../errors.ts";
import type { TextKey, TextParams } from "../i18n/i18n.ts";

const DELIMITER = "---";

type FrontMatter = {
  yamlSource: string;
  body: string;
};

function invalidFile(
  key: TextKey,
  params: TextParams = {},
  cause?: unknown,
): AppError {
  return new AppError(
    "SKILL_FILE_INVALID",
    key,
    cause === undefined ? { params } : { cause, params },
  );
}

function splitFrontMatter(content: string): FrontMatter {
  const normalized = content.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");
  const lines = normalized.split("\n");
  if (lines[0]?.trimEnd() !== DELIMITER) {
    throw invalidFile("skills:errors.missingHeader");
  }
  const closingIndex = lines.findIndex(
    (line, index) => index > 0 && line.trimEnd() === DELIMITER,
  );
  if (closingIndex === -1) {
    throw invalidFile("skills:errors.unclosedHeader");
  }
  return {
    yamlSource: lines.slice(1, closingIndex).join("\n"),
    body: lines.slice(closingIndex + 1).join("\n"),
  };
}

// toJS() also throws, for instance on an unresolved alias.
function readYaml(source: string): unknown {
  try {
    const document = parseDocument(source, { uniqueKeys: true });
    const [yamlError] = document.errors;
    if (yamlError) {
      throw yamlError;
    }
    return document.toJS();
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw invalidFile("skills:errors.invalidYaml", { detail }, cause);
  }
}

function parseHeader(source: string) {
  const result = skillSummarySchema.safeParse(readYaml(source));
  if (!result.success) {
    const [issue] = result.error.issues;
    const field =
      issue && issue.path.length > 0 ? issue.path.join(".") : "header";
    throw invalidFile("skills:errors.invalidHeader", { field }, result.error);
  }
  return result.data;
}

export function parseSkillFile(content: string): Skill {
  const { yamlSource, body } = splitFrontMatter(content);
  const result = skillSchema.safeParse({ ...parseHeader(yamlSource), body });
  if (!result.success) {
    const [issue] = result.error.issues;
    const field =
      issue && issue.path.length > 0 ? issue.path.join(".") : "body";
    throw invalidFile("skills:errors.invalidFile", { field }, result.error);
  }
  return result.data;
}

export function serializeSkillFile(skill: Skill): string {
  const result = skillSchema.safeParse(skill);
  if (!result.success) {
    const [issue] = result.error.issues;
    const field =
      issue && issue.path.length > 0 ? issue.path.join(".") : "skill";
    throw invalidFile("skills:errors.invalidSkill", { field }, result.error);
  }
  const header = stringify(
    { name: result.data.name, description: result.data.description },
    { lineWidth: 0 },
  );
  return `${DELIMITER}\n${header}${DELIMITER}\n${result.data.body}`;
}
