import { passkeyClient } from "@better-auth/passkey/client";
import { twoFactorClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Same-origin client: the server serves the app and /api/auth. */
export const authClient = createAuthClient({
  plugins: [passkeyClient(), twoFactorClient()],
});
