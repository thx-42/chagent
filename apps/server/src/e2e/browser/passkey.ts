import type { CDPSession, Page } from "playwright";

/** Chromium's virtual authenticator: the real WebAuthn ceremony, no hardware. */
export type Device = {
  cdp: CDPSession;
  id: string;
};

export async function addDevice(page: Page): Promise<Device> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  return { cdp, id: await newAuthenticator(cdp) };
}

async function newAuthenticator(cdp: CDPSession): Promise<string> {
  const { authenticatorId } = await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  );
  return authenticatorId;
}

/** Swaps in an empty authenticator, as a second physical device would be. */
export async function replaceDevice(device: Device): Promise<void> {
  await device.cdp.send("WebAuthn.removeVirtualAuthenticator", {
    authenticatorId: device.id,
  });
  device.id = await newAuthenticator(device.cdp);
}

/** Copies the passkeys to another browser, as a synced keychain does. */
export async function syncPasskeys(from: Device, to: Device): Promise<void> {
  const { credentials } = await from.cdp.send("WebAuthn.getCredentials", {
    authenticatorId: from.id,
  });
  for (const credential of credentials) {
    await to.cdp.send("WebAuthn.addCredential", {
      authenticatorId: to.id,
      credential,
    });
  }
}
