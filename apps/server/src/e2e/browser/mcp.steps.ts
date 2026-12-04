import type { Page } from "playwright";
import { expect } from "vitest";
import { startMcpHttpServer } from "../../mcp/testing/http-server.ts";
import { startMcpOAuthServer } from "../../mcp/testing/oauth-server.ts";
import {
  answered,
  button,
  closeSettings,
  sees,
  shot,
  write,
} from "./actions.ts";
import type { World } from "./world.ts";

const token = "secret-1";

async function openMcp(world: World): Promise<void> {
  await world.page.goto(`${world.server.origin}/settings?section=mcp`);
  await sees(world.page, "Serveurs connectés");
}

function row(page: Page, title: string) {
  return page.getByRole("row").filter({
    has: page.getByRole("rowheader", { name: title, exact: true }),
  });
}

/** Slice 4, 1: the officials, and a registry entry that prefills the form. */
export async function browsesTheCatalog(world: World): Promise<void> {
  const { page } = world;
  await openMcp(world);
  for (const name of ["GitHub", "Google Workspace", "Notion", "Linear"]) {
    await sees(page, name);
  }
  await page.getByRole("searchbox").fill("météo");
  await sees(page, "Prévisions à trois jours");
  await sees(page, "Non vérifié");
  await shot(page, "t4-01-catalog");
  await button(page, "Installer").click();
  await page.locator("#mcp-custom-url").waitFor();
  expect(await page.locator("#mcp-custom-url").inputValue()).toBe(
    "https://meteo.exemple.fr/mcp",
  );
}

/** Slice 4, 3: a remote server with a header, tested then added. */
export async function addsAHeaderServer(world: World): Promise<void> {
  const { page } = world;
  const server = await startMcpHttpServer();
  world.cleanups.push(server.close);
  await openMcp(world);
  await page.getByRole("tab", { name: "Personnalisé" }).click();
  await page.locator("#mcp-custom-title").fill("Echo");
  await page.locator("#mcp-custom-url").fill(server.url);
  await page.locator("#mcp-custom-auth").selectOption("header");
  await page.locator("#mcp-custom-header-name").fill("Authorization");
  await page.locator("#mcp-custom-header-value").fill(`Bearer ${token}`);
  await button(page, "Tester la connexion").click();
  await sees(page, "✓ 1 outil trouvé");
  await shot(page, "t4-02-custom");
  await button(page, "Ajouter").click();
  await row(page, "Echo").getByText("Connecté").waitFor();
  expect(await page.content()).not.toContain(token);
}

/** Slice 4, 2: "Connecter", the service's page, and back to a connected card. */
export async function connectsWithOauth(world: World): Promise<void> {
  const { page } = world;
  const server = await startMcpOAuthServer();
  world.cleanups.push(server.close);
  await openMcp(world);
  await page.getByRole("tab", { name: "Personnalisé" }).click();
  await page.locator("#mcp-custom-title").fill("Carnet");
  await page.locator("#mcp-custom-url").fill(server.url);
  await page.locator("#mcp-custom-auth").selectOption("oauth");
  await button(page, "Ajouter").click();
  await row(page, "Carnet").getByRole("button", { name: "Gérer" }).click();
  await button(page, "Connecter").click();
  await sees(page, /est connecté\./);
  await row(page, "Carnet").getByText("Connecté").waitFor();
  expect(server.issued()).toBeGreaterThan(0);
  await shot(page, "t4-03-oauth");
}

/** Slice 4, 4: a pasted `mcpServers` block, its secret put in the vault. */
export async function importsABlock(world: World): Promise<void> {
  const { page } = world;
  await openMcp(world);
  await page.getByRole("tab", { name: "Importer" }).click();
  await page.locator("#mcp-import-json").fill(
    JSON.stringify({
      mcpServers: {
        agenda: {
          url: "https://agenda.exemple.fr/mcp",
          headers: { Authorization: "Bearer secret-agenda" },
        },
      },
    }),
  );
  await button(page, "Analyser").click();
  await sees(page, "1 serveur détecté · 1 secret à ranger dans le coffre");
  await shot(page, "t4-04-import");
  await button(page, "Importer la sélection").click();
  await sees(page, "1 serveur importé");
  expect(await page.content()).not.toContain("secret-agenda");
}

/** Slice 4, 5-6: the server given to the agent, whose tool then runs. */
export async function lendsAServerToTheAgent(world: World): Promise<void> {
  const { page, fake } = world;
  await openMcp(world);
  // The box follows the server: it is ticked once the access is saved.
  const give = page.getByRole("checkbox", { name: /^Donner Echo à Minou/ });
  await give.click();
  await page.getByRole("button", { name: /^Echo · outils de Minou/ }).click();
  await page.getByRole("checkbox", { name: "Activer echo" }).waitFor();
  await shot(page, "t4-05-access");
  await closeSettings(page);

  await page.goto(world.server.origin);
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page.getByRole("link", { name: /@minou/ }).click();
  await button(page, "Envoyer un message").click();
  await page.waitForURL(/\/t\//);
  fake.queue(
    { chunks: [], tool: { name: "echo__echo", input: { text: "coucou" } } },
    { chunks: ["L’écho répond."] },
  );
  await write(page, "Essaie l’écho.");
  await answered(page, "L’écho répond.");
  expect(fake.calls.at(-1)?.body).toContain("coucou");
  const line = page.getByText(/^echo · echo/).last();
  await line.waitFor();
  // The thread follows the answer, though pages above it grow after loading.
  const height = page.viewportSize()?.height ?? 0;
  await expect
    .poll(async () => {
      const box = await line.boundingBox();
      return box !== null && box.y + box.height < height;
    })
    .toBe(true);
  await shot(page, "t4-06-chat");
  await line.click();
  await shot(page, "t4-07-tool-line");
}
