import pino from "pino";
import type { SecretRegistry } from "./secret-registry.ts";

const sensitiveFields = [
  "authorization",
  "cookie",
  "set-cookie",
  "apiKey",
  "api_key",
  "token",
  "password",
  "secret",
];

const paths = sensitiveFields.flatMap((field) => {
  const property = `["${field}"]`;
  return [property, `*${property}`, `req.headers${property}`];
});

export function createLogger({
  registry,
  destination,
}: {
  registry: SecretRegistry;
  destination?: pino.DestinationStream;
}): pino.Logger {
  return pino(
    {
      name: "chagent",
      redact: paths,
      hooks: {
        streamWrite(line) {
          // Decode each JSON string independently so masking cannot alter JSON syntax.
          return line.replace(/"(?:[^"\\]|\\.)*"/g, (token) => {
            const value: string = JSON.parse(token);
            const masked = registry.mask(value);
            return masked === value ? token : JSON.stringify(masked);
          });
        },
      },
    },
    destination,
  );
}
