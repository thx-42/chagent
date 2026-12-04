import { type Skill, skillSchema, skillSummarySchema } from "@chagent/shared";
import { parseDocument, stringify } from "yaml";
import { AppError } from "../errors.ts";

const DELIMITER = "---";

type FrontMatter = {
  yamlSource: string;
  body: string;
};

function invalidFile(message: string, cause?: unknown): AppError {
  return new AppError(
    "SKILL_FILE_INVALID",
    message,
    cause === undefined ? undefined : { cause },
  );
}

function splitFrontMatter(content: string): FrontMatter {
  const normalized = content.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");
  const lines = normalized.split("\n");
  if (lines[0]?.trimEnd() !== DELIMITER) {
    throw invalidFile(
      "L'en-tête YAML est absent : le fichier SKILL.md doit commencer par une ligne « --- ». Ajoutez l'en-tête ou régénérez le fichier.",
    );
  }
  const closingIndex = lines.findIndex(
    (line, index) => index > 0 && line.trimEnd() === DELIMITER,
  );
  if (closingIndex === -1) {
    throw invalidFile(
      "L'en-tête YAML n'est pas fermé : ajoutez une ligne « --- » après les champs. Le corps Markdown commence après cette ligne.",
    );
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
    throw invalidFile(
      `L'en-tête YAML est invalide : ${detail}. Corrigez la syntaxe entre les deux lignes « --- ».`,
      cause,
    );
  }
}

function parseHeader(source: string) {
  const result = skillSummarySchema.safeParse(readYaml(source));
  if (!result.success) {
    const [issue] = result.error.issues;
    const field =
      issue && issue.path.length > 0 ? issue.path.join(".") : "en-tête";
    throw invalidFile(
      `En-tête de skill invalide : le champ « ${field} » est incorrect. Il faut « name » (minuscules, chiffres, tirets) et « description » (1 à 1024 caractères).`,
      result.error,
    );
  }
  return result.data;
}

export function parseSkillFile(content: string): Skill {
  const { yamlSource, body } = splitFrontMatter(content);
  const result = skillSchema.safeParse({ ...parseHeader(yamlSource), body });
  if (!result.success) {
    const [issue] = result.error.issues;
    const field =
      issue && issue.path.length > 0 ? issue.path.join(".") : "corps";
    throw invalidFile(
      `Fichier de skill invalide : le champ « ${field} » est incorrect. Vérifiez l'en-tête et la taille du corps (50000 caractères au plus).`,
      result.error,
    );
  }
  return result.data;
}

export function serializeSkillFile(skill: Skill): string {
  const result = skillSchema.safeParse(skill);
  if (!result.success) {
    const [issue] = result.error.issues;
    const field =
      issue && issue.path.length > 0 ? issue.path.join(".") : "skill";
    throw invalidFile(
      `Skill invalide : le champ « ${field} » est incorrect. Vérifiez le nom, la description et la taille du corps.`,
      result.error,
    );
  }
  const header = stringify(
    { name: result.data.name, description: result.data.description },
    { lineWidth: 0 },
  );
  return `${DELIMITER}\n${header}${DELIMITER}\n${result.data.body}`;
}
