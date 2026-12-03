import { randomBytes } from "node:crypto";
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/server";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createApp } from "../app.ts";
import * as authSchema from "../db/auth-schema.ts";
import { handle } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { createAuth } from "./auth.ts";
import type { RegistrationGate } from "./registration.ts";
import { createSoftwareAuthenticator } from "./testing/software-authenticator.ts";

const origin = "https://chagent.example.test:8787";
const registerOptions =
  "/api/auth/passkey/generate-register-options?context=setup";
const verifyRegistration = "/api/auth/passkey/verify-registration";
const authenticateOptions = "/api/auth/passkey/generate-authenticate-options";
const verifyAuthentication = "/api/auth/passkey/verify-authentication";
const sessionPath = "/api/auth/get-session";

type Session = { cookies: Map<string, string> };
type Server = ReturnType<typeof createApp>;
type Authenticator = ReturnType<typeof createSoftwareAuthenticator>;

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;

beforeEach(async () => {
  testDb = await createTestDatabase();
});

afterEach(async () => {
  await testDb.cleanup();
});

function authWith(registration: RegistrationGate) {
  return createAuth({
    db: testDb.db,
    origin,
    secret: randomBytes(32).toString("base64"),
    registration,
  });
}

function createGate() {
  const userId = randomBytes(8).toString("hex");
  let completions = 0;
  const registrant = { userId, handle: "minou", displayName: "Minou" };
  const gate: RegistrationGate = {
    async resolve() {
      return registrant;
    },
    complete() {
      completions += 1;
    },
  };
  return { gate, userId, completed: () => completions };
}

function createSession(): Session {
  return { cookies: new Map() };
}

function storeCookies(session: Session, setCookies: string[]): void {
  for (const setCookie of setCookies) {
    const [pair = ""] = setCookie.split(";");
    const separator = pair.indexOf("=");
    const name = pair.slice(0, separator).trim();
    const value = pair.slice(separator + 1);
    if (!name) continue;
    if (value === "") session.cookies.delete(name);
    else session.cookies.set(name, value);
  }
}

async function call(
  server: Server,
  session: Session,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("origin", origin);
  if (session.cookies.size > 0) {
    headers.set(
      "cookie",
      [...session.cookies]
        .map(([name, value]) => `${name}=${value}`)
        .join("; "),
    );
  }
  const response = await server.request(path, { ...init, headers });
  storeCookies(session, response.headers.getSetCookie());
  return response;
}

function post(
  server: Server,
  session: Session,
  path: string,
  body: unknown,
): Promise<Response> {
  return call(server, session, path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function registerPasskey(
  server: Server,
  session: Session,
  authenticator: Authenticator,
): Promise<Response> {
  const optionsResponse = await call(server, session, registerOptions);
  expect(optionsResponse.status).toBe(200);
  const options =
    (await optionsResponse.json()) as PublicKeyCredentialCreationOptionsJSON;
  const response = authenticator.register(options);
  return post(server, session, verifyRegistration, { response });
}

async function signIn(
  server: Server,
  session: Session,
  authenticator: Authenticator,
): Promise<Response> {
  const optionsResponse = await call(server, session, authenticateOptions);
  expect(optionsResponse.status).toBe(200);
  const options =
    (await optionsResponse.json()) as PublicKeyCredentialRequestOptionsJSON;
  const response = authenticator.authenticate(options);
  return post(server, session, verifyAuthentication, { response });
}

async function bootstrap() {
  const { gate, userId, completed } = createGate();
  const server = createApp({ auth: authWith(gate) });
  const authenticator = createSoftwareAuthenticator(origin);
  const session = createSession();
  const response = await registerPasskey(server, session, authenticator);
  expect(response.status).toBe(200);
  return { server, authenticator, session, gate, userId, completed };
}

test("registers a user, handle and passkey, then opens a session", async () => {
  const { server, session, userId, completed } = await bootstrap();
  const { db } = testDb;
  expect(db.select().from(authSchema.user).all()).toHaveLength(1);
  expect(db.select().from(authSchema.passkey).all()).toHaveLength(1);
  expect(db.select().from(handle).all()).toMatchObject([
    { handle: "minou", userId },
  ]);
  expect(completed()).toBe(1);

  const sessionResponse = await call(server, session, sessionPath);
  expect(await sessionResponse.json()).toMatchObject({
    user: { id: userId, handle: "minou", name: "Minou" },
  });
});

test("signs in with the passkey alone and starts a new session", async () => {
  const { server, authenticator, userId } = await bootstrap();
  const signInSession = createSession();
  const response = await signIn(server, signInSession, authenticator);
  expect(response.status).toBe(200);

  const sessionResponse = await call(server, signInSession, sessionPath);
  expect(await sessionResponse.json()).toMatchObject({ user: { id: userId } });
  expect(testDb.db.select().from(authSchema.session).all()).toHaveLength(2);
});

test("adds a second passkey to a signed-in user without a new session", async () => {
  const { server, authenticator, session } = await bootstrap();
  const sessionsBefore = testDb.db
    .select()
    .from(authSchema.session)
    .all().length;

  const response = await registerPasskey(server, session, authenticator);
  expect(response.status).toBe(200);

  const { db } = testDb;
  expect(db.select().from(authSchema.passkey).all()).toHaveLength(2);
  expect(db.select().from(authSchema.user).all()).toHaveLength(1);
  expect(db.select().from(authSchema.session).all()).toHaveLength(
    sessionsBefore,
  );
});

test("refuses a registration response signed for another origin", async () => {
  const { gate, completed } = createGate();
  const server = createApp({ auth: authWith(gate) });
  const session = createSession();
  const optionsResponse = await call(server, session, registerOptions);
  const options =
    (await optionsResponse.json()) as PublicKeyCredentialCreationOptionsJSON;

  const evil = createSoftwareAuthenticator("https://evil.example");
  const response = await post(server, session, verifyRegistration, {
    response: evil.register(options),
  });

  expect(response.status).toBe(400);
  const { db } = testDb;
  expect(db.select().from(authSchema.user).all()).toHaveLength(0);
  expect(db.select().from(authSchema.passkey).all()).toHaveLength(0);
  expect(completed()).toBe(0);
});
