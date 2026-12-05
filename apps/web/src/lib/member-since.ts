/** A joining date as people write it in the interface language. */
export function formatMemberSince(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(
    new Date(iso),
  );
}
