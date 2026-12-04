import { expect } from "vitest";
import { answered, button, photo, sees, shot } from "./actions.ts";
import { addDevice, type Device } from "./passkey.ts";
import { API_KEY, INSECURE_HOST, type World } from "./world.ts";

export async function warnsWithoutHttps(world: World): Promise<void> {
  const context = await world.browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(
      `http://${INSECURE_HOST}:${world.server.port}/installation#jeton`,
    );
    await sees(page, /non sécurisée/);
    await sees(page, /les passkeys ne fonctionneront/);
  } finally {
    await context.close();
  }
}

export async function createAccount(world: World): Promise<Device> {
  const { page } = world;
  const link = world.server.setupLink();
  if (!link) throw new Error("Aucun lien d’installation dans le journal.");
  const device = await addDevice(page);
  await page.goto(link);
  await sees(page, "✓ sécurisée");
  await shot(page, "01-bienvenue");
  await button(page, "Commencer").click();
  await page.locator("#install-display-name").fill("Teo");
  await page.locator("#install-handle").fill("teo");
  await page.locator('input[type="file"]').setInputFiles(await photo(page));
  await button(page, "Créer ma passkey").click();
  await page.waitForURL(/\/bienvenue$/);
  return device;
}

export async function createWorkspaceAndProvider(world: World): Promise<void> {
  const { page, fake } = world;
  await page.locator("#workspace-name").fill("Maison");
  await button(page, "Continuer").click();
  await page.getByRole("button", { name: /Compatible OpenAI/ }).click();
  await page.locator("#provider-base-url").fill(fake.baseUrl);
  await page.locator("#provider-key").fill(API_KEY);
  await button(page, "Tester et enregistrer").click();
  await sees(page, /est enregistré · 1 modèles/);
  await sees(page, /\{\{vault:/);
  await shot(page, "02-fournisseur");
  await button(page, "Continuer").click();
}

export async function createFirstAgent(world: World): Promise<void> {
  const { page, fake } = world;
  const next = button(page, "Suivant ›");
  await page.locator("#agent-name").fill("Minou");
  await page.locator("#agent-handle").fill("minou");
  await sees(page, "Disponible.");
  await next.click();
  await button(page, "Voyages et démarches").click();
  await next.click();
  await next.click();
  await page.locator("#agent-context").fill("Je voyage souvent en Asie.");
  await next.click();
  await page.locator("#agent-provider").selectOption({ index: 1 });
  await page.locator("#agent-model").selectOption("demo");
  await next.click();
  await shot(page, "03-agent");
  fake.queue({ chunks: ["Bonjour, ", "je suis Minou."] });
  await button(page, "Créer l’agent").click();
}

export async function arrivesInGeneral(world: World): Promise<void> {
  const { page } = world;
  await answered(page, "Bonjour, je suis Minou.");
  await sees(page, "Prochaines étapes :");
  expect(page.url()).toMatch(/\/w\/[^/]+\/t\//);
  await shot(page, "04-arrivee");
}
