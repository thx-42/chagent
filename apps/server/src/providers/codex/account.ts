import {
  type ChatgptLogin,
  chatgptLoginSchema,
  type SubscriptionQuotas,
} from "@chagent/shared";
import { z } from "zod";
import { quotasOf } from "./quotas.ts";
import type { RpcConnection } from "./rpc.ts";

export type DeviceLogin = ChatgptLogin & { loginId: string };

const deviceLoginResponseSchema = chatgptLoginSchema.extend({
  type: z.literal("chatgptDeviceCode"),
  loginId: z.string(),
});

const chatgptAccountSchema = z.object({
  type: z.literal("chatgpt"),
  email: z.string().nullable(),
  planType: z.string(),
});

const accountResponseSchema = z.object({
  account: z.union([
    z.null(),
    chatgptAccountSchema,
    z.object({ type: z.string() }),
  ]),
  requiresOpenaiAuth: z.boolean(),
});

const rateLimitsResponseSchema = z.object({ rateLimits: z.unknown() });

const modelListResponseSchema = z.object({
  data: z.array(
    z.object({
      model: z.string(),
      displayName: z.string(),
      hidden: z.boolean(),
    }),
  ),
  nextCursor: z.string().nullable(),
});

const emptySchema = z.object({});

export async function startDeviceLogin(
  rpc: RpcConnection,
): Promise<DeviceLogin> {
  const response = await rpc.request(
    "account/login/start",
    { type: "chatgptDeviceCode" },
    deviceLoginResponseSchema,
  );
  return {
    loginId: response.loginId,
    verificationUrl: response.verificationUrl,
    userCode: response.userCode,
  };
}

/** Null when signed out. */
export async function readAccount(
  rpc: RpcConnection,
): Promise<{ email: string | null; plan: string | null } | null> {
  const response = await rpc.request(
    "account/read",
    { refreshToken: false },
    accountResponseSchema,
  );
  const account = chatgptAccountSchema.safeParse(response.account);
  if (!account.success) return null;
  return { email: account.data.email, plan: account.data.planType };
}

export async function readQuotas(
  rpc: RpcConnection,
): Promise<SubscriptionQuotas | null> {
  const response = await rpc.request(
    "account/rateLimits/read",
    {},
    rateLimitsResponseSchema,
  );
  return quotasOf(response.rateLimits);
}

/** Visible models only, by their `model` id. */
export async function listCodexModels(rpc: RpcConnection): Promise<string[]> {
  const response = await rpc.request("model/list", {}, modelListResponseSchema);
  return response.data
    .filter((model) => !model.hidden)
    .map((model) => model.model);
}

export async function logout(rpc: RpcConnection): Promise<void> {
  await rpc.request("account/logout", {}, emptySchema);
}
