const reference = /\{\{vault:([^}]*)\}\}/g;

/** Every string of a tool's arguments, however deep. */
function strings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(strings);
  }
  return [];
}

/** The logins a call's arguments name as `{{vault:name}}`, once each. */
export function secretNamesIn(input: unknown): string[] {
  const names = strings(input).flatMap((text) =>
    [...text.matchAll(reference)].map((found) => found[1] ?? ""),
  );
  return [...new Set(names)];
}

/**
 * The arguments with each `{{vault:name}}` replaced by its value, at the very
 * moment of the call: neither the model nor the journal ever sees it.
 */
export function withSecrets(
  input: unknown,
  secretOf: (name: string) => string,
): unknown {
  if (typeof input === "string") {
    return input.replace(reference, (_, name: string) => secretOf(name));
  }
  if (Array.isArray(input))
    return input.map((item) => withSecrets(item, secretOf));
  if (typeof input === "object" && input !== null) {
    return Object.fromEntries(
      Object.entries(input).map(([key, item]) => [
        key,
        withSecrets(item, secretOf),
      ]),
    );
  }
  return input;
}
