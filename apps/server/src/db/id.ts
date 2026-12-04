import { v7 } from "uuid";

/** Increasing even within one millisecond: messages are ordered by id. */
export function newId(): string {
  return v7();
}
