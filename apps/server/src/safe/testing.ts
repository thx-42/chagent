import { totpNow } from "@chagent/shared";
import type { Browser } from "../auth/testing/passkey-client.ts";

/** A passkey account turns two-factor on, as the vault asks the first time. */
export async function enableTwoFactor(
  browser: Browser,
): Promise<{ totpURI: string; backupCodes: string[] }> {
  const enabled = await browser.post("/api/auth/two-factor/enable", {});
  if (!enabled.ok) throw new Error(`2FA enable failed: ${enabled.status}`);
  const enrollment = (await enabled.json()) as {
    totpURI: string;
    backupCodes: string[];
  };
  const verified = await browser.post("/api/auth/two-factor/verify-totp", {
    code: totpNow(enrollment.totpURI).code,
  });
  if (!verified.ok) throw new Error(`2FA verify failed: ${verified.status}`);
  return enrollment;
}

/** Opens the vault of a freshly signed-in passkey account. */
export async function openSafe(browser: Browser): Promise<string> {
  const { totpURI } = await enableTwoFactor(browser);
  const unlocked = await browser.post("/api/safe/unlock", {
    code: totpNow(totpURI).code,
  });
  if (!unlocked.ok) throw new Error(`Unlock failed: ${unlocked.status}`);
  return totpURI;
}
