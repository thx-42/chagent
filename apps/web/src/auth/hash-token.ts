/** The token travels in the fragment, so it never reaches the server logs. */
export function tokenFromHash(hash: string): string | null {
  const token = hash.startsWith("#") ? hash.slice(1) : hash;
  return token.length > 0 ? token : null;
}
