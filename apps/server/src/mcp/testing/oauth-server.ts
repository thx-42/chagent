import { createHash } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { z } from "zod";
import { readText, serveMcp } from "./http-server.ts";

type State = {
  base: string;
  registration: boolean;
  challenge: string;
  issued: number;
  /** The only access token the MCP endpoint lets in. */
  valid: string;
};

function json(response: ServerResponse, body: unknown, status = 200): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function metadata(state: State) {
  const { base } = state;
  return {
    issuer: base,
    authorization_endpoint: `${base}/authorize`,
    token_endpoint: `${base}/token`,
    ...(state.registration && { registration_endpoint: `${base}/register` }),
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
  };
}

function granted(state: State, form: URLSearchParams): boolean {
  if (form.get("grant_type") === "refresh_token") {
    return form.get("refresh_token") === `refresh-${state.issued}`;
  }
  const hash = createHash("sha256")
    .update(form.get("code_verifier") ?? "")
    .digest("base64url");
  return form.get("code") === "good-code" && hash === state.challenge;
}

async function token(
  state: State,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const form = new URLSearchParams(await readText(request));
  if (!granted(state, form)) {
    json(response, { error: "invalid_grant" }, 400);
    return;
  }
  state.issued += 1;
  state.valid = `access-${state.issued}`;
  json(response, {
    access_token: state.valid,
    refresh_token: `refresh-${state.issued}`,
    token_type: "Bearer",
    expires_in: 3600,
  });
}

const registrationSchema = z.looseObject({
  redirect_uris: z.array(z.string()),
});

async function handle(
  state: State,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const path = new URL(request.url ?? "/", state.base).pathname;
  if (path.startsWith("/.well-known/oauth-protected-resource")) {
    json(response, {
      resource: `${state.base}/mcp`,
      authorization_servers: [state.base],
    });
  } else if (path === "/.well-known/oauth-authorization-server") {
    json(response, metadata(state));
  } else if (path === "/authorize") {
    // The human who says yes at once, in a real browser.
    const asked = new URL(request.url ?? "/", state.base).searchParams;
    const back = new URL(asked.get("redirect_uri") ?? state.base);
    state.challenge = asked.get("code_challenge") ?? "";
    back.searchParams.set("code", "good-code");
    back.searchParams.set("state", asked.get("state") ?? "");
    response.writeHead(302, { location: back.href }).end();
  } else if (path === "/register" && state.registration) {
    const body = registrationSchema.parse(JSON.parse(await readText(request)));
    json(response, { ...body, client_id: "registered-client" }, 201);
  } else if (path === "/token") {
    await token(state, request, response);
  } else if (path !== "/mcp") {
    response.writeHead(404).end();
  } else if (request.headers.authorization !== `Bearer ${state.valid}`) {
    response.writeHead(401).end();
  } else {
    await serveMcp(request, response);
  }
}

/**
 * An MCP server behind OAuth, with its authorization server: discovery,
 * dynamic registration, PKCE and refresh.
 */
export async function startMcpOAuthServer({ registration = true } = {}) {
  const state: State = {
    base: "",
    registration,
    challenge: "",
    issued: 0,
    valid: "none",
  };
  const server = createServer((request, response) => {
    handle(state, request, response).catch(() => response.destroy());
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("The test OAuth server has no TCP address.");
  }
  state.base = `http://127.0.0.1:${address.port}`;
  return {
    url: `${state.base}/mcp`,
    /** What the human's click does: remembers the PKCE challenge. */
    approve(authorizationUrl: URL): string {
      state.challenge =
        authorizationUrl.searchParams.get("code_challenge") ?? "";
      return "good-code";
    },
    /** The access token stops working, as when it expires. */
    expire(): void {
      state.valid = "none";
    },
    issued: () => state.issued,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}
