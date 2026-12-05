const vaultRef = /\{\{vault:[^}]*\}\}/g;

/**
 * Replaces every `{{vault:name}}` in `text` by its secret, at the moment of
 * use only.
 */
export function substituteVaultRefs(
  text: string,
  resolve: (ref: string) => string,
): string {
  return text.replace(vaultRef, (ref) => resolve(ref));
}
