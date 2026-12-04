import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import { answered, button, sees, shot, write } from "./actions.ts";
import type { World } from "./world.ts";

/** Tranche 3, parcours 1 : ChatGPT connecté par un code, quotas affichés. */
export async function connectsChatgpt(world: World): Promise<void> {
  const { page } = world;
  await page.goto(`${world.server.origin}/moi`);
  await page
    .getByRole("button", { name: /ChatGPT/ })
    .first()
    .click();
  await button(page, "Se connecter").click();
  await sees(page, "K7QF-2M9D");
  await shot(page, "t3-01-code");
  await sees(page, "62 % utilisés");
  await sees(page, "teo@example.test");
  await shot(page, "t3-02-connecte");
}

/** Tranche 3, parcours 3 et 4 : un agent passe sur ChatGPT et répond par Codex. */
export async function answersOnChatgpt(world: World): Promise<void> {
  const { page } = world;
  const folder = join(world.dataDir, "subscriptions");
  const [providerId] = await readdir(folder);
  expect(providerId).toBeDefined();
  await writeFile(
    join(folder, providerId ?? "", "codex", "fake-script.json"),
    JSON.stringify([{ say: "Codex répond." }]),
  );
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page.getByRole("link", { name: /@minou/ }).click();
  await page
    .getByRole("link", { name: /^Modèle/ })
    .first()
    .click();
  await page.locator("#agent-provider").selectOption("chatgpt");
  await page.locator("#agent-model").selectOption("gpt-6.2-sol");
  await shot(page, "t3-03-modele");
  await button(page, "Enregistrer").click();
  await sees(page, "Modifications enregistrées.");
  await button(page, "Envoyer un message").click();
  await page.waitForURL(/\/t\//);
  await write(page, "Bonjour Codex");
  await answered(page, "Codex répond.");
}
