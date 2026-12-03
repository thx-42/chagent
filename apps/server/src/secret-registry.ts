export type SecretRegistry = {
  add(value: string): void;
  mask(text: string): string;
};

export function createSecretRegistry(): SecretRegistry {
  const values = new Set<string>();
  let pattern: RegExp | undefined;

  return {
    add(value) {
      if (!value || values.has(value)) return;
      values.add(value);
      pattern = undefined;
    },
    mask(text) {
      if (!values.size) return text;
      pattern ??= new RegExp(
        [...values]
          .sort((left, right) => right.length - left.length)
          .map((value) => RegExp.escape(value))
          .join("|"),
        "g",
      );
      return text.replace(pattern, "[Redacted]");
    },
  };
}
