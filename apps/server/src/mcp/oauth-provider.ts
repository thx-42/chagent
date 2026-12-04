import type { McpRemoteConfig, McpServer } from "@chagent/shared";
import type {
  OAuthClientProvider,
  OAuthDiscoveryState,
} from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientMetadata } from "@modelcontextprotocol/sdk/shared/auth.js";
import { type OAuthStoreDeps, oauthStore } from "./oauth-store.ts";

export const callbackPath = "/api/mcp/oauth/callback";

/** One authorization a human is going through, kept in memory. */
export type OAuthFlow = {
  state: string;
  verifier?: string;
  discovery?: OAuthDiscoveryState;
  /** Where the human must go, once the SDK asks. */
  authorizationUrl?: URL;
};

export type ProviderInput = {
  deps: OAuthStoreDeps;
  origin: string;
  workspaceId: string;
  server: McpServer;
  config: McpRemoteConfig;
  /** Absent for a run: it may refresh tokens, never ask a human. */
  flow?: OAuthFlow;
};

/** Google only gives a refresh token when asked this way. */
function adjusted(url: URL): URL {
  if (url.hostname === "accounts.google.com") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
  }
  return url;
}

function metadata(redirectUrl: string, secret: boolean): OAuthClientMetadata {
  return {
    client_name: "chagent",
    redirect_uris: [redirectUrl],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: secret ? "client_secret_post" : "none",
  };
}

/** The client a human typed in, when the server cannot register one. */
function typedClient(input: ProviderInput) {
  const { clientId, clientSecret } = input.config.oauth ?? {};
  if (!clientId) return undefined;
  const secret =
    clientSecret && input.deps.vault.resolve(input.workspaceId, clientSecret);
  return { client_id: clientId, ...(secret && { client_secret: secret }) };
}

/** The SDK's view of one server's OAuth, backed by the vault. */
export function oauthProvider(input: ProviderInput): OAuthClientProvider {
  const { flow, server } = input;
  const store = oauthStore(input.deps, input.workspaceId, server.name);
  const redirectUrl = new URL(callbackPath, input.origin).href;
  const typed = Boolean(input.config.oauth?.clientId);
  let verifier = flow?.verifier;
  return {
    redirectUrl,
    clientMetadata: metadata(
      redirectUrl,
      Boolean(input.config.oauth?.clientSecret),
    ),
    ...(flow && { state: () => flow.state }),
    clientInformation: () => typedClient(input) ?? store.client(),
    ...(!typed && { saveClientInformation: store.saveClient }),
    tokens: store.tokens,
    saveTokens: store.saveTokens,
    redirectToAuthorization(url) {
      if (flow) flow.authorizationUrl = adjusted(url);
    },
    saveCodeVerifier(value) {
      verifier = value;
      if (flow) flow.verifier = value;
    },
    codeVerifier: () => verifier ?? "",
    saveDiscoveryState(state) {
      if (flow) flow.discovery = state;
    },
    discoveryState: () => flow?.discovery,
    invalidateCredentials(scope) {
      if (scope === "all" || scope === "tokens") store.forget("tokens");
      if (scope === "all" || scope === "client") store.forget("client");
    },
  };
}
