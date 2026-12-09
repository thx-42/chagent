import { registrationContextSchema } from "@felis/shared";
import type { Browser } from "./passkey-client.ts";

export const testPassword = "correct horse battery";

/** The first-run setup, ending with a password: the account is signed in. */
export async function installWithPassword(
  browser: Browser,
  token: string,
  account = { handle: "teo", displayName: "Teo" },
  password = testPassword,
): Promise<Response> {
  const started = await browser.post("/api/setup", { token, ...account });
  if (!started.ok) throw new Error(`Setup refused: ${started.status}`);
  const { context } = registrationContextSchema.parse(await started.json());
  return browser.post("/api/setup/password", { context, password });
}

export function signInWithPassword(
  browser: Browser,
  handle = "teo",
  password = testPassword,
): Promise<Response> {
  return browser.post("/api/sign-in/password", { handle, password });
}
