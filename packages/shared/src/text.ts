import { z } from "zod";

// Controls and invisible formatting characters (bidi overrides, zero-width
// spaces…). The zero-width joiner stays: emoji are built with it.
const hidden = /(?!‍)[\p{Cc}\p{Cf}\p{Cs}]/gu;

/** One visible line: no line break, control or invisible character. */
export function oneLine(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").replace(hidden, "").trim();
}

/** A name or a label typed by someone, cleaned before its length is checked. */
export function lineSchema(min: number, max: number) {
  return z.string().transform(oneLine).pipe(z.string().min(min).max(max));
}
