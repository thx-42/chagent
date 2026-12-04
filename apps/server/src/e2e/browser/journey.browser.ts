import { afterAll, beforeAll, describe, expect, test } from "vitest";
import * as account from "./account.steps.ts";
import * as additions from "./additions.steps.ts";
import * as chat from "./chat.steps.ts";
import * as install from "./install.steps.ts";
import * as interfaces from "./interfaces.steps.ts";
import type { Device } from "./passkey.ts";
import * as rooms from "./rooms.steps.ts";
import * as subscriptions from "./subscriptions.steps.ts";
import { API_KEY, createWorld, type World } from "./world.ts";

/** Tranche 3 additions: commands, mentions, skills, generated interfaces. */
function additionSteps(world: () => World): void {
  test("slice 3, additions. / menu and /stats", () =>
    additions.offersCommands(world()));
  test("slice 3, additions. skill forced by $ and attached file", () =>
    additions.sendsAFileAndASkill(world()));
  test("slice 3, additions. A2UI interface sent back to the agent", () =>
    interfaces.showsAnInterface(world()));
  test("slice 3, additions. isolated free page", () =>
    interfaces.showsAFreePage(world()));
}

/** The steps follow "Parcours à tester" of docs/tranches/1.md, in order. */
describe("slice 1 in a real browser", () => {
  let world: World;
  let device: Device;

  beforeAll(async () => {
    world = await createWorld();
  });
  afterAll(async () => {
    await world?.close();
  });

  test("2. warning when the address is not HTTPS", () =>
    install.warnsWithoutHttps(world));
  test("1, 3. setup link, account, photo and passkey", async () => {
    device = await install.createAccount(world);
  });
  test("4, 5. workspace and tested provider, key in the vault", () =>
    install.createWorkspaceAndProvider(world));
  test("6. first agent, born in a chat", () => install.createFirstAgent(world));
  test("7. arrival in #général", () => install.arrivesInGeneral(world));
  test("8. Markdown answer", () => chat.streamsMarkdown(world));
  test("8. stopping an answer", () => chat.stopsAnAnswer(world));
  test("9. reload during an answer", () => chat.survivesAReload(world));
  test("10. second thread, separate context", () =>
    chat.keepsThreadsApart(world));
  test("10 bis. Agents space and private threads", () =>
    chat.opensPrivateThreads(world));
  test("10 ter. unread avatar in the rail", () =>
    chat.stacksUnreadAnswers(world));
  test("11. editing the agent", () => chat.editsTheAgent(world));
  test("12. restart during an answer", () => chat.recoversFromARestart(world));
  test("14. nickname, photo and theme", () => account.editsTheProfile(world));
  test("14 bis. dressing up your cat", () => account.dressesOwnCat(world));
  test("15. revoking a session", () => account.revokesASession(world, device));
  test("15. passkeys: add, delete, last one protected", () =>
    account.managesPasskeys(world, device));
  test("13. phone size, by touch", () => account.worksOnAPhone(world));
  test("16. single-use recovery link", () =>
    account.recoversALostPasskey(world));

  additionSteps(() => world);
  test("slice 3, 1. ChatGPT connected with a code", () =>
    subscriptions.connectsChatgpt(world));
  test("slice 3, 3-4. an agent answers through Codex", () =>
    subscriptions.answersOnChatgpt(world));

  test("rooms and categories: create, rename, move, delete", () =>
    rooms.managesRooms(world));
  test("no console error, no key in the logs", () => {
    // Only the free page's refused request is expected (interfaces.steps.ts).
    expect(
      world.problems.filter((text) => !text.includes(interfaces.pageProbe)),
    ).toEqual([]);
    expect([...world.logs, world.server.logs()].join("")).not.toContain(
      API_KEY,
    );
    for (const call of world.fake.calls) {
      expect(call.userAgent).toMatch(/^chagent/);
    }
  });
});
