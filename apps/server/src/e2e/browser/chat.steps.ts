import { expect } from "vitest";
import {
  answered,
  button,
  conversation,
  gone,
  sees,
  shot,
  write,
} from "./actions.ts";
import type { World } from "./world.ts";

export async function streamsMarkdown(world: World): Promise<void> {
  const { page, fake } = world;
  fake.queue({ chunks: ["Voici ", "**du gras**."] });
  await write(page, "Montre-moi du gras.");
  await answered(page, "du gras");
  await gone(conversation(page).getByText("**du gras**"));
}

export async function stopsAnAnswer(world: World): Promise<void> {
  const { page, fake } = world;
  fake.queue({ chunks: ["Début de réponse ", "jamais vue."], blockAfter: 1 });
  await write(page, "Parle longtemps.");
  await answered(page, "Début de réponse");
  await sees(page, "Minou est en train d’écrire…");
  await shot(page, "05-en-train-d-ecrire");
  await button(page, "Arrêter").click();
  await sees(page, "Réponse arrêtée.");
  fake.release();
  await page.reload();
  await answered(page, "Début de réponse");
  expect(await page.getByText("jamais vue.").count()).toBe(0);
}

export async function survivesAReload(world: World): Promise<void> {
  const { page, fake } = world;
  fake.queue({
    chunks: ["Avant la coupure, ", "après la coupure."],
    blockAfter: 1,
  });
  await write(page, "Raconte.");
  await answered(page, "Avant la coupure,");
  await page.reload();
  await answered(page, "Avant la coupure,");
  fake.release();
  await answered(page, "Avant la coupure, après la coupure.");
}

export async function keepsThreadsApart(world: World): Promise<void> {
  const { page, fake } = world;
  await page.locator("#new-thread-title").fill("Japon");
  await button(page, "Créer le fil").click();
  await page.getByRole("heading", { name: "Japon" }).waitFor();
  fake.queue({ chunks: ["Cap sur Kyoto."] });
  await write(page, "Prépare le Japon.");
  await answered(page, "Cap sur Kyoto.");
  const sent = fake.calls.at(-1)?.body ?? "";
  expect(sent).toContain("Prépare le Japon.");
  expect(sent).not.toContain("Raconte.");
}

export async function opensPrivateThreads(world: World): Promise<void> {
  const { page, fake } = world;
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page.getByLabel("Rechercher un agent").fill("min");
  await shot(page, "06-agents");
  await button(page, "Message privé").click();
  await page.waitForURL(/\/t\//);
  fake.queue({ chunks: ["En privé, je t’écoute."] });
  await write(page, "Tu es là ?");
  await answered(page, "En privé, je t’écoute.");
  await page.locator("summary", { hasText: "Nouveau fil" }).click();
  await page.locator("#new-dm-thread-title").fill("Visa");
  await button(page, "Créer").click();
  await page.getByRole("heading", { name: "Minou · Visa" }).waitFor();
}

export async function stacksUnreadAnswers(world: World): Promise<void> {
  const { page, fake } = world;
  fake.queue({ chunks: ["Réponse pendant ton absence."], blockAfter: 0 });
  await write(page, "Réponds plus tard.");
  await fake.waitBlocked();
  await page.getByRole("link", { name: "Maison", exact: true }).click();
  await page.waitForURL(/\/w\//);
  fake.release();
  const unread = page.getByRole("link", { name: "Minou · messages non lus" });
  await unread.waitFor({ timeout: 40_000 });
  await shot(page, "07-non-lu");
  await unread.click();
  await answered(page, "Réponse pendant ton absence.");
  await gone(unread);
}

export async function editsTheAgent(world: World): Promise<void> {
  const { page, fake } = world;
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page.getByRole("link", { name: /@minou/ }).click();
  await page.locator("#agent-edit-name").fill("Minou Chef");
  await page.locator("#agent-edit-description").fill("Cheffe des voyages");
  // The tabs keep what was typed: one save covers them all.
  await page
    .getByRole("link", { name: /^Instructions/ })
    .first()
    .click();
  await page.locator("#agent-edit-body").fill("Réponds en alexandrins.");
  await button(page, "Enregistrer").click();
  await sees(page, "Modifications enregistrées.");
  await page.reload();
  expect(await page.locator("#agent-edit-body").inputValue()).toContain(
    "alexandrins",
  );
  await button(page, "Envoyer un message").click();
  await page.waitForURL(/\/t\//);
  fake.queue({ chunks: ["Douze syllabes, voilà."] });
  await write(page, "Un vers ?");
  await answered(page, "Douze syllabes, voilà.");
  expect(fake.calls.at(-1)?.body).toContain("Réponds en alexandrins.");
}

export async function recoversFromARestart(world: World): Promise<void> {
  const { page, fake } = world;
  fake.queue({ chunks: ["Je réfléchis ", "encore."], blockAfter: 1 });
  await write(page, "Réfléchis.");
  await answered(page, "Je réfléchis");
  await world.restart(() => fake.release());
  await page
    .getByText("Réponse interrompue par un redémarrage.")
    .waitFor({ timeout: 30_000 });
  await shot(page, "08-interrompu");
  fake.queue({ chunks: ["Cette fois c’est fini."] });
  await button(page, "Relancer un tour").click();
  await answered(page, "Cette fois c’est fini.");
}
