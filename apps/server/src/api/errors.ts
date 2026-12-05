import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Logger } from "pino";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { requestLocale } from "../i18n/request-locale.ts";

const statusByCode: Record<
  string,
  400 | 401 | 403 | 404 | 409 | 413 | 422 | 502
> = {
  INVALID_REQUEST: 400,
  MCP_OFFICIAL_INPUT: 400,
  UNAUTHENTICATED: 401,
  WEBHOOK_UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  REGISTRATION_CLOSED: 403,
  INVALID_TOKEN: 403,
  NOT_FOUND: 404,
  MEMORY_NOT_FOUND: 404,
  SKILL_NOT_FOUND: 404,
  NOTE_NOT_FOUND: 404,
  SENSOR_NOT_FOUND: 404,
  NO_ACCOUNT: 409,
  HANDLE_TAKEN: 409,
  PROVIDER_EXISTS: 409,
  MCP_SERVER_EXISTS: 409,
  MCP_CARD_APPLIED: 409,
  NOTE_EXISTS: 409,
  MCP_UNREACHABLE: 502,
  MCP_TOOL_GONE: 409,
  MCP_NO_OAUTH: 409,
  MCP_NO_HOLDER: 409,
  MCP_OAUTH_FAILED: 502,
  MCP_UNAUTHORIZED: 502,
  NO_QUESTION: 409,
  QUESTION_REQUIRED: 409,
  RUN_NOT_RETRYABLE: 409,
  IMAGE_TOO_LARGE: 413,
  FILE_TOO_LARGE: 413,
  WEBHOOK_TOO_LARGE: 413,
  SECRET_VALUE_REQUIRED: 400,
  INVALID_SECRET_NAME: 400,
  AGENT_FILE_INVALID: 422,
  NOTE_INVALID: 422,
  INVALID_IMAGE: 422,
  UNKNOWN_PROVIDER: 422,
  SKILL_FILE_INVALID: 422,
  MENTION_INVALID: 422,
  PAGE_SEND_INVALID: 422,
  PROVIDER_REJECTED: 422,
  PROVIDER_UNREACHABLE: 502,
  CLAUDE_TOKEN_REFUSED: 422,
  CLAUDE_UNAVAILABLE: 502,
  SENSOR_NOT_TESTABLE: 422,
  SENSOR_TEST_FAILED: 422,
};

/** Known errors become `{ code, message }`; anything else is logged. */
export function errorHandler(logger?: Logger) {
  return (error: Error, context: Context) => {
    if (error instanceof HTTPException) return error.getResponse();
    if (error instanceof AppError) {
      const status = statusByCode[error.code];
      if (status) {
        return context.json(
          {
            code: error.code,
            message: error.messageIn(requestLocale(context)),
          },
          status,
        );
      }
    }
    logger?.error({ err: error, path: context.req.path }, "Request failed");
    return context.json(
      {
        code: "INTERNAL",
        message: translate(requestLocale(context), "common:errors.internal"),
      },
      500,
    );
  };
}
