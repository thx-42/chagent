import type { ChatgptLogin } from "@chagent/shared";
import { startDeviceLogin } from "./account.ts";
import type { RpcConnection } from "./rpc.ts";

/** A device-code login the pool is following, or its last failure. */
export type LoginState =
  | { state: "pending"; login: ChatgptLogin; loginId: string }
  | { state: "error"; message: string | null };

type Link = {
  rpc: RpcConnection;
  release: () => void;
};

type PendingLogin = {
  login: ChatgptLogin;
  loginId: string;
  release: () => void;
};

/** Follows device-code logins per provider while keeping their app-server alive. */
export function createLoginTracker(
  acquire: (providerId: string) => Promise<Link>,
) {
  const pending = new Map<string, PendingLogin>();
  const states = new Map<string, LoginState>();

  async function login(providerId: string): Promise<ChatgptLogin> {
    const current = pending.get(providerId);
    if (current) return current.login;
    const link = await acquire(providerId);
    try {
      const device = await startDeviceLogin(link.rpc);
      const login = {
        verificationUrl: device.verificationUrl,
        userCode: device.userCode,
      };
      pending.set(providerId, {
        login,
        loginId: device.loginId,
        release: () => link.release(),
      });
      states.set(providerId, {
        state: "pending",
        login,
        loginId: device.loginId,
      });
      return login;
    } catch (cause) {
      link.release();
      throw cause;
    }
  }

  function completed(
    providerId: string,
    loginId: string,
    success: boolean,
    error: string | null,
  ): void {
    const current = pending.get(providerId);
    if (!current || current.loginId !== loginId) return;
    pending.delete(providerId);
    if (success) {
      states.delete(providerId);
    } else {
      states.set(providerId, {
        state: "error",
        // Codex's own words, or none: the API words a refusal in the asker's language.
        message: error,
      });
    }
    current.release();
  }

  return {
    login,
    completed,
    stateOf: (providerId: string) => states.get(providerId),
  };
}
