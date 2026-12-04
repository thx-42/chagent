import { readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "vitest";
import { answered, button, saveChanges, sees, shot, write } from "./actions.ts";
import type { World } from "./world.ts";

/** Tranche 3, parcours 1 : ChatGPT connecté par un code, quotas affichés. */
export async function connectsChatgpt(world: World): Promise<void> {
  const { page } = world;
  // The gear at the bottom left opens the settings.
  await page.goto(world.server.origin);
  await page.getByRole("link", { name: "Paramètres" }).click();
  await page.getByRole("link", { name: "Fournisseurs", exact: true }).click();
  await button(page, "+ Ajouter").click();
  await page.getByRole("button", { name: /Codex/ }).click();
  await button(page, "Se connecter").click();
  await sees(page, "K7QF-2M9D");
  await shot(page, "t3-01-code");
  await sees(page, "62 %");
  await sees(page, /teo@example\.test/);
  await shot(page, "t3-02-connecte");
  await page.keyboard.press("Escape");
  await page.waitForURL((url) => !url.pathname.startsWith("/moi"));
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
  await saveChanges(page);
  await button(page, "Envoyer un message").click();
  await page.waitForURL(/\/t\//);
  await write(page, "Bonjour Codex");
  await answered(page, "Codex répond.");
  // Its profile card: the AGENT tag by the name, the provider by the model.
  await page
    .getByRole("complementary", { name: "Membres" })
    .getByText("Minou Chef")
    .first()
    .click();
  await page.getByRole("dialog").getByText("via").waitFor();
  await shot(page, "t3-04-profil-agent");
  await page.keyboard.press("Escape");
}
