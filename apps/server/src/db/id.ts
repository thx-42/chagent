import { randomUUIDv7 } from "node:crypto";

export function newId(): string {
  return randomUUIDv7();
}
