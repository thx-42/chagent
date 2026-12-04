import { type AgentFile, agentFileSchema } from "@chagent/shared";
import { parseDocument, stringify } from "yaml";
import type { z } from "zod";
import { AppError } from "../errors.ts";

const DELIMITER = "---";

type FrontMatter = {
  yamlSource: string;
  body: string;
};

function invalidFile(message: string, cause?: unknown): AppError {
  return new AppError(
    "AGENT_FILE_INVALID",
    message,
    cause === undefined ? undefined : { cause },
  );
}

function splitFrontMatter(content: string): FrontMatter {
  const normalized = content.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");
  const lines = normalized.split("\n");
  if (lines[0]?.trimEnd() !== DELIMITER) {
    throw invalidFile(
      "L'en-tête YAML est absent : le fichier d'agent doit commencer par une ligne « --- ». Ajoutez l'en-tête ou régénérez le fichier.",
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

function describeIssue(issue: z.core.$ZodIssue): string {
  const path = issue.path[0] === "header" ? issue.path.slice(1) : issue.path;
  const field = path.length > 0 ? path.join(".") : "en-tête";
  switch (issue.code) {
    case "unrecognized_keys":
      return `le champ « ${issue.keys.join(" », « ")} » n'est pas autorisé ; supprimez-le ou corrigez son nom`;
    case "too_big":
      return `le champ « ${field} » dépasse la valeur maximale de ${String(issue.maximum)} ; corrigez ce champ`;
    case "too_small":
      return `le champ « ${field} » est en dessous de la valeur minimale de ${String(issue.minimum)} ; corrigez ce champ`;
    case "invalid_type":
      return `le champ « ${field} » doit être de type ${issue.expected} ; corrigez ce champ`;
    case "invalid_format":
      return `le champ « ${field} » n'a pas le format attendu ; corrigez ce champ`;
    case "invalid_value":
      return `le champ « ${field} » doit valoir ${issue.values.map(String).join(" ou ")} ; corrigez ce champ`;
    default:
      return `le champ « ${field} » est invalide ; corrigez ce champ`;
  }
}

function validationError(error: z.ZodError): AppError {
  const [issue] = error.issues;
  const detail = issue ? describeIssue(issue) : "un champ est invalide";
  return invalidFile(`Fichier d'agent invalide : ${detail}.`, error);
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

export function parseAgentFile(content: string): AgentFile {
  const { yamlSource, body } = splitFrontMatter(content);
  const result = agentFileSchema.safeParse({
    header: readYaml(yamlSource),
    body,
  });
  if (!result.success) {
    throw validationError(result.error);
  }
  return result.data;
}

export function serializeAgentFile(file: AgentFile): string {
  const result = agentFileSchema.safeParse(file);
  if (!result.success) {
    throw validationError(result.error);
  }
  const header = stringify(result.data.header, { lineWidth: 0 });
  return `${DELIMITER}\n${header}${DELIMITER}\n${result.data.body}`;
}
