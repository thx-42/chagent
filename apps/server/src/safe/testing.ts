import { totpNow } from "@felis/shared";
import { testPassword } from "../auth/testing/account.ts";
import type { Browser } from "../auth/testing/passkey-client.ts";

/** The signed-in account sets up its authenticator, as the vault asks. */
export async function enableTwoFactor(
  browser: Browser,
): Promise<{ totpURI: string; backupCodes: string[] }> {
  const enabled = await browser.post("/api/auth/two-factor/enable", {
    password: testPassword,
  });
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

/** Opens the vault of the signed-in account. */
export async function openSafe(browser: Browser): Promise<string> {
  const { totpURI } = await enableTwoFactor(browser);
  const unlocked = await browser.post("/api/safe/unlock", {
    password: testPassword,
    code: totpNow(totpURI).code,
  });
  if (!unlocked.ok) throw new Error(`Unlock failed: ${unlocked.status}`);
  return totpURI;
}
