import { afterAll, beforeAll, describe, expect, test } from "vitest";
import * as account from "./account.steps.ts";
import * as chat from "./chat.steps.ts";
import * as install from "./install.steps.ts";
import type { Device } from "./passkey.ts";
import * as subscriptions from "./subscriptions.steps.ts";
import { API_KEY, createWorld, type World } from "./world.ts";

/** The steps follow « Parcours à tester » of docs/tranches/1.md, in order. */
describe("tranche 1 dans un vrai navigateur", () => {
  let world: World;
  let device: Device;

  beforeAll(async () => {
    world = await createWorld();
  });
  afterAll(async () => {
    await world?.close();
  });

  test("2. alerte quand l’adresse n’est pas en HTTPS", () =>
    install.warnsWithoutHttps(world));
  test("1, 3. lien d’installation, compte, photo et passkey", async () => {
    device = await install.createAccount(world);
  });
  test("4, 5. workspace et fournisseur testé, clé au coffre", () =>
    install.createWorkspaceAndProvider(world));
  test("6. premier agent, né dans un chat", () =>
    install.createFirstAgent(world));
  test("7. arrivée dans #général", () => install.arrivesInGeneral(world));
  test("8. réponse en Markdown", () => chat.streamsMarkdown(world));
  test("8. arrêt d’une réponse", () => chat.stopsAnAnswer(world));
  test("9. rechargement pendant une réponse", () =>
    chat.survivesAReload(world));
  test("10. second fil, contexte séparé", () => chat.keepsThreadsApart(world));
  test("10 bis. espace Agents et fils privés", () =>
    chat.opensPrivateThreads(world));
  test("10 ter. avatar non lu dans le rail", () =>
    chat.stacksUnreadAnswers(world));
  test("11. modification de l’agent", () => chat.editsTheAgent(world));
  test("12. redémarrage pendant une réponse", () =>
    chat.recoversFromARestart(world));
  test("14. pseudo, photo et thème", () => account.editsTheProfile(world));
  test("14 bis. habiller son chat", () => account.dressesOwnCat(world));
  test("15. révoquer une session", () =>
    account.revokesASession(world, device));
  test("15. passkeys : ajout, suppression, dernière protégée", () =>
    account.managesPasskeys(world, device));
  test("13. taille d’un téléphone, au doigt", () =>
    account.worksOnAPhone(world));
  test("16. lien de récupération à usage unique", () =>
    account.recoversALostPasskey(world));

  test("tranche 3, 1. ChatGPT connecté par un code", () =>
    subscriptions.connectsChatgpt(world));
  test("tranche 3, 3-4. un agent répond par Codex", () =>
    subscriptions.answersOnChatgpt(world));

  test("aucune erreur dans la console, aucune clé dans les journaux", () => {
    expect(world.problems).toEqual([]);
    expect([...world.logs, world.server.logs()].join("")).not.toContain(
      API_KEY,
    );
    for (const call of world.fake.calls) {
      expect(call.userAgent).toMatch(/^chagent/);
    }
  });
});
