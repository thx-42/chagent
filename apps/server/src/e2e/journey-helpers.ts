import {
  createAgentResponseSchema,
  dmResponseSchema,
  dmsSchema,
  meSchema,
  providerSchema,
  registrationContextSchema,
  sidebarSchema,
  threadStateSchema,
  workspaceSchema,
} from "@chagent/shared";
import { expect } from "vitest";
import {
  type Browser,
  createBrowser,
  registerPasskey,
  signInWithPasskey,
} from "../auth/testing/passkey-client.ts";
import { createSoftwareAuthenticator } from "../auth/testing/software-authenticator.ts";
import {
  fetchServer,
  type RunningServer,
  runRecoveryLink,
  waitFor,
} from "./harness.ts";
import type { FakeProvider } from "./provider.ts";

export async function ok(
  responsePromise: Promise<Response>,
  label: string,
): Promise<Response> {
  const response = await responsePromise;
  if (!response.ok) {
    throw new Error(
      `${label} a échoué (${response.status}) : ${await response.text()}`,
    );
  }
  return response;
}

export async function state(browser: Browser, threadId: string) {
  const response = await ok(
    browser.get(`/api/threads/${threadId}/messages`),
    "lecture du fil",
  );
  return threadStateSchema.parse(await response.json());
}

export async function say(
  browser: Browser,
  threadId: string,
  bodyMd: string,
): Promise<void> {
  await ok(
    browser.post(`/api/threads/${threadId}/messages`, { bodyMd }),
    "envoi du message",
  );
}

export async function waitForAnswer(
  browser: Browser,
  threadId: string,
  text: string,
) {
  return waitFor(async () => {
    const { messages, runs } = await state(browser, threadId);
    const last = messages.at(-1);
    if (last?.bodyMd !== text || runs.at(-1)?.status !== "done") {
      throw new Error(
        `dernière réponse : « ${last?.bodyMd ?? "aucune"} » (${runs.at(-1)?.status ?? "aucun run"})`,
      );
    }
    return last;
  }, `la réponse « ${text} »`);
}

export async function install(server: RunningServer): Promise<Browser> {
  const token = server.setupLink()?.split("#")[1];
  if (!token) {
    throw new Error("Le lien d’installation est absent du journal du serveur.");
  }
  const browser = createBrowser(fetchServer(server.baseUrl), server.origin);
  const started = await ok(
    browser.post("/api/setup", {
      token,
      handle: "teo",
      displayName: "Teo",
    }),
    "démarrage de l’installation",
  );
  const { context } = registrationContextSchema.parse(await started.json());
  const authenticator = createSoftwareAuthenticator(server.origin);
  const registered = await registerPasskey(browser, authenticator, context);
  if (!registered.ok) {
    throw new Error(
      `Inscription refusée (${registered.status}) : ${await registered.text()}`,
    );
  }
  return browser;
}

async function createProvider(
  browser: Browser,
  workspaceId: string,
  fake: FakeProvider,
  apiKey: string,
): Promise<void> {
  const response = await ok(
    browser.post(`/api/workspaces/${workspaceId}/providers`, {
      preset: "openai-compatible",
      name: "local",
      baseUrl: fake.baseUrl,
      apiKey,
    }),
    "création du fournisseur",
  );
  providerSchema.parse(await response.json());
}

export async function setUpWorkspace(
  browser: Browser,
  fake: FakeProvider,
  apiKey: string,
): Promise<{ agentId: string; threadId: string }> {
  const workspace = workspaceSchema.parse(
    await (
      await ok(
        browser.post("/api/workspaces", {
          name: "Maison",
          icon: "M",
          locale: "fr",
          timezone: "Europe/Paris",
        }),
        "création de l’espace de travail",
      )
    ).json(),
  );
  await createProvider(browser, workspace.id, fake, apiKey);
  const agent = createAgentResponseSchema.parse(
    await (
      await ok(
        browser.post(`/api/workspaces/${workspace.id}/agents`, {
          handle: "minou",
          name: "Minou",
          description: "Assistant",
          appearance: { hue: 24, pattern: "solid" },
          provider: "local",
          model: "demo",
          body: "Tu es Minou.",
        }),
        "création de l’agent",
      )
    ).json(),
  );
  const threadId = agent.threadId;
  if (!threadId) {
    throw new Error("Le premier agent n’a pas ouvert le salon #général.");
  }
  await waitForAnswer(browser, threadId, "Bonjour, je suis Minou.");
  const sidebar = sidebarSchema.parse(
    await (
      await ok(
        browser.get(`/api/workspaces/${workspace.id}/sidebar`),
        "lecture de la barre latérale",
      )
    ).json(),
  );
  const general = sidebar.rooms.find((room) => room.name === "général");
  if (!general?.threads.some((thread) => thread.id === threadId)) {
    throw new Error("La présentation n’est pas arrivée dans #général.");
  }
  await say(browser, threadId, "Quel temps ?");
  await waitForAnswer(browser, threadId, "Il fait beau.");
  return { agentId: agent.id, threadId };
}

export async function dmJourney(
  browser: Browser,
  agentId: string,
): Promise<void> {
  const dm = dmResponseSchema.parse(
    await (
      await ok(browser.post(`/api/agents/${agentId}/dm`, {}), "ouverture du MP")
    ).json(),
  );
  await say(browser, dm.threadId, "Tu es là ?");
  await waitForAnswer(browser, dm.threadId, "Ici, en privé.");
  const unread = dmsSchema.parse(
    await (await ok(browser.get("/api/dms"), "lecture des MP")).json(),
  );
  const entry = unread.dms.find((item) => item.channelId === dm.channelId);
  expect(entry?.unread).toBe(1);
  const thread = await state(browser, dm.threadId);
  const last = thread.messages.at(-1);
  if (!last) throw new Error("Le MP n’a aucun message à marquer comme lu.");
  await ok(
    browser.post(`/api/threads/${dm.threadId}/read`, { messageId: last.id }),
    "marquage du MP comme lu",
  );
  const read = dmsSchema.parse(
    await (await ok(browser.get("/api/dms"), "relecture des MP")).json(),
  );
  expect(read.dms.find((item) => item.channelId === dm.channelId)?.unread).toBe(
    0,
  );
}

export async function waitPartial(browser: Browser, threadId: string) {
  return waitFor(async () => {
    const { runs } = await state(browser, threadId);
    const running = runs.find(
      (entry) =>
        entry.status === "running" && entry.text.startsWith("Je réfléchis"),
    );
    if (!running) throw new Error("le texte partiel n’est pas encore écrit");
    return running;
  }, "le début de la réponse bloquée");
}

export async function recoverPasskey(
  server: RunningServer,
  dataDir: string,
): Promise<void> {
  const token = await runRecoveryLink({ dataDir, origin: server.origin });
  const browser = createBrowser(fetchServer(server.baseUrl), server.origin);
  const authenticator = createSoftwareAuthenticator(server.origin);
  const recovery = await ok(
    browser.post("/api/recovery", { token }),
    "ouverture du lien de récupération",
  );
  const { context } = registrationContextSchema.parse(await recovery.json());
  const registered = await registerPasskey(browser, authenticator, context);
  expect(registered.ok).toBe(true);
  await ok(browser.post("/api/auth/sign-out", {}), "déconnexion");
  expect((await browser.get("/api/me")).status).toBe(401);
  const signedIn = await signInWithPasskey(browser, authenticator);
  expect(signedIn.ok).toBe(true);
  const me = meSchema.parse(
    await (await ok(browser.get("/api/me"), "reconnexion")).json(),
  );
  expect(me.user.handle).toBe("teo");
}
