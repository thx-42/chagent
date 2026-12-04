import { type AgentFile, agentFileSchema } from "@chagent/shared";
import { parseDocument, stringify } from "yaml";
import type { z } from "zod";
import { AppError } from "../errors.ts";
import type { TextKey, TextParams } from "../i18n/i18n.ts";

const DELIMITER = "---";

type FrontMatter = {
  yamlSource: string;
  body: string;
};

type IssueText = { key: TextKey; params: TextParams };

function invalidFile(
  key: TextKey,
  params: TextParams,
  cause?: unknown,
): AppError {
  return new AppError(
    "AGENT_FILE_INVALID",
    key,
    cause === undefined ? { params } : { cause, params },
  );
}

function splitFrontMatter(content: string): FrontMatter {
  const normalized = content.replace(/\r\n/g, "\n").replace(/^\uFEFF/, "");
  const lines = normalized.split("\n");
  if (lines[0]?.trimEnd() !== DELIMITER) {
    throw invalidFile("agents:errors.agentFile.missingHeader", {});
  }
  const closingIndex = lines.findIndex(
    (line, index) => index > 0 && line.trimEnd() === DELIMITER,
  );
  if (closingIndex === -1) {
    throw invalidFile("agents:errors.agentFile.unclosedHeader", {});
  }
  return {
    yamlSource: lines.slice(1, closingIndex).join("\n"),
    body: lines.slice(closingIndex + 1).join("\n"),
  };
}

function describeIssue(issue: z.core.$ZodIssue): IssueText {
  const path = issue.path[0] === "header" ? issue.path.slice(1) : issue.path;
  const field = path.join(".");
  switch (issue.code) {
    case "unrecognized_keys":
      return {
        key: "agents:errors.agentFile.issueUnrecognizedKeys",
        params: { keys: issue.keys.join(", ") },
      };
    case "too_big":
      return field
        ? {
            key: "agents:errors.agentFile.tooBig",
            params: { field, maximum: String(issue.maximum) },
          }
        : {
            key: "agents:errors.agentFile.tooBigHeader",
            params: { maximum: String(issue.maximum) },
          };
    case "too_small":
      return field
        ? {
            key: "agents:errors.agentFile.tooSmall",
            params: { field, minimum: String(issue.minimum) },
          }
        : {
            key: "agents:errors.agentFile.tooSmallHeader",
            params: { minimum: String(issue.minimum) },
          };
    case "invalid_type":
      return field
        ? {
            key: "agents:errors.agentFile.invalidType",
            params: { field, expected: String(issue.expected) },
          }
        : {
            key: "agents:errors.agentFile.invalidTypeHeader",
            params: { expected: String(issue.expected) },
          };
    case "invalid_format":
      return field
        ? { key: "agents:errors.agentFile.invalidFormat", params: { field } }
        : { key: "agents:errors.agentFile.invalidFormatHeader", params: {} };
    case "invalid_value": {
      const values = issue.values.map(String).join(", ");
      return field
        ? {
            key: "agents:errors.agentFile.invalidValue",
            params: { field, values },
          }
        : {
            key: "agents:errors.agentFile.invalidValueHeader",
            params: { values },
          };
    }
    default:
      return field
        ? { key: "agents:errors.agentFile.invalidField", params: { field } }
        : { key: "agents:errors.agentFile.invalidFieldHeader", params: {} };
  }
}

function validationError(error: z.ZodError): AppError {
  const [issue] = error.issues;
  if (!issue) {
    return invalidFile("agents:errors.agentFile.validationNoIssue", {}, error);
  }
  const { key, params } = describeIssue(issue);
  return invalidFile(key, params, error);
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
    throw invalidFile("agents:errors.agentFile.invalidYaml", { detail }, cause);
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
