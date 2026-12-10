import { afterAll, beforeAll, describe, test } from "vitest";
import { button, sees, shot } from "./actions.ts";
import * as install from "./install.steps.ts";
import { createWorld, type World } from "./world.ts";

/** The first run without a workspace: the agent lives in one's own space. */
describe("first run, workspace skipped", () => {
  let world: World;

  beforeAll(async () => {
    world = await createWorld();
  });
  afterAll(async () => {
    await world?.close();
  });

  test("account, provider, « Plus tard », then an agent of one's own", async () => {
    const { page } = world;
    await install.createAccount(world);
    await install.testsAProvider(world);
    await button(page, "Plus tard").click();
    await page.waitForURL(/\/agent$/);
    await shot(page, "skip-agent");
    await install.createFirstAgent(world);
    // It stays in the talk with the new agent, with one's account at hand.
    await page.waitForURL(/\/w\/[^/]+\/t\//);
    await sees(page, "Profil appliqué : Minou (@minou).");
    await page.getByTitle("Modifier mon profil").waitFor();
    await shot(page, "skip-messages");
    await page.goto(new URL("/", page.url()).href);
    await page.waitForURL(/\/messages/);
    await sees(page, "Minou");
  });
});
