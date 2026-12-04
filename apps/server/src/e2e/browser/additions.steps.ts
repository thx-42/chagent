import type { Page } from "playwright";
import { expect } from "vitest";
import {
  answered,
  button,
  closeSettings,
  conversation,
  sees,
  shot,
} from "./actions.ts";
import type { World } from "./world.ts";

function composer(page: Page) {
  return page.getByRole("textbox", { name: /^Écrire à / });
}

async function openDm(page: Page, origin: string): Promise<void> {
  await page.goto(origin);
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page.getByRole("link", { name: /@minou/ }).click();
  await button(page, "Envoyer un message").click();
  await page.waitForURL(/\/t\//);
}

/** Tranche 3, ajouts : le menu `/`, et `/stats` répondu par chagent seul. */
export async function offersCommands(world: World): Promise<void> {
  const { page } = world;
  await openDm(page, world.server.origin);
  const calls = world.fake.calls.length;
  await composer(page).fill("/");
  const menu = page.getByRole("listbox", { name: "Suggestions" });
  await menu.getByText("/usage").waitFor();
  await shot(page, "t3-05-menu-commandes");
  await composer(page).fill("/stats");
  await composer(page).press("Escape");
  await composer(page).press("Enter");
  const panel = page.getByRole("region", { name: "Chiffres du fil" });
  await panel.getByText("vu par toi seul").waitFor();
  await panel.getByText("Messages").waitFor();
  await shot(page, "t3-06-stats");
  await panel.getByRole("button", { name: "Fermer" }).click();
  expect(world.fake.calls.length).toBe(calls);
}

/** Une skill écrite dans les Paramètres, imposée par $, avec un fichier joint. */
export async function sendsAFileAndASkill(world: World): Promise<void> {
  const { page, fake } = world;
  await page.getByRole("link", { name: "Paramètres" }).click();
  await page.getByRole("link", { name: "Skills", exact: true }).click();
  await button(page, "+ Nouvelle skill").click();
  await page.locator("#skill-name").fill("courses");
  await page.locator("#skill-description").fill("Ranger une liste de courses");
  await page.locator("#skill-body").fill("Toujours trier par rayon.");
  await button(page, "Enregistrer").click();
  await sees(page, "Ranger une liste de courses");
  // Closing the settings goes back to the private thread.
  await closeSettings(page);
  await page.waitForURL(/\/t\//);

  await page.locator('input[type="file"]').setInputFiles({
    name: "liste.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("pain;2\nlait;1"),
  });
  await page
    .getByRole("list", { name: "Fichiers joints" })
    .getByText("liste.csv")
    .waitFor();
  await composer(page).fill("Range ma liste $cou");
  await page.getByRole("option", { name: /\$courses/ }).waitFor();
  await composer(page).press("Enter");
  expect(await composer(page).inputValue()).toBe("Range ma liste $courses ");
  await shot(page, "t3-07-fichier-skill");
  fake.queue({ chunks: ["Rayon boulangerie : pain."] });
  await composer(page).press("Enter");
  await answered(page, "Rayon boulangerie : pain.");
  const sent = fake.calls.at(-1)?.body ?? "";
  expect(sent).toContain("pain;2");
  expect(sent).toContain("Toujours trier par rayon.");
}
