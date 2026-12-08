import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  machinesSchema,
  projectsSchema,
  projectThreadSchema,
} from "@chagent/shared";
import type { Page } from "playwright";
import { expect, test } from "vitest";
import { initRepository, sh } from "../../api/project-git-testing.ts";
import { waitFor } from "../harness.ts";
import { button, openWorkspace, sees, shot } from "./actions.ts";
import { startTestSpawner, type TestSpawner } from "./test-spawner.ts";
import type { World } from "./world.ts";

/** The workspace and project of the IDE's address. */
function idsOf(page: Page): { workspaceId: string; projectId: string } {
  const [, workspaceId = "", projectId = ""] =
    /\/w\/([^/]+)\/projects\/([^/?]+)/.exec(page.url()) ?? [];
  return { workspaceId, projectId };
}

/** The server restarts with a spawner; the test one joins and the machine comes online. */
async function startsTheMachine(world: World): Promise<TestSpawner> {
  const tokenFile = join(world.dataDir, "spawner.token");
  await world.restart(undefined, { CHAGENT_SPAWNER_TOKEN_FILE: tokenFile });
  const spawner = await startTestSpawner({
    url: `ws://127.0.0.1:${world.server.port}/spawner`,
    tokenFile,
  });
  world.cleanups.push(spawner.close);
  const { origin } = world.server;
  // The machine is read again every 15 s: the first reading found no spawner yet.
  await waitFor(
    async () => {
      const response = await world.page.request.get(
        `${origin}/api/instance/machines`,
      );
      const { machines } = machinesSchema.parse(await response.json());
      const local = machines.find((machine) => machine.id === "local");
      if (local?.state !== "online") throw new Error("Ce serveur est éteint");
    },
    "the local machine is online",
    25_000,
  );
  return spawner;
}

/** « kumo-web », empty, created from the Projects space and turned on. */
async function createsTheProject(world: World): Promise<void> {
  const { page } = world;
  await page.goto(world.server.origin);
  // Maison, where Pixel lives: the last steps left the page in another workspace.
  await openWorkspace(page);
  await page.getByRole("link", { name: "Projets", exact: true }).click();
  await button(page, "Nouveau projet").click();
  const dialog = page.getByRole("dialog", { name: "Nouveau projet" });
  await dialog.getByRole("textbox", { name: "Nom" }).fill("kumo-web");
  await button(dialog, "Créer").click();
  await dialog.waitFor({ state: "detached" });
  await button(page, "Allumer").click();
  await sees(page, "Allumé");
  await shot(page, "80-code-projects");
}

/** What a human would have typed in the terminal, which needs a container. */
async function seedsTheFolder(dir: string): Promise<void> {
  await mkdir(join(dir, "src"));
  await writeFile(join(dir, "README.md"), "# kumo-web\n\nLe site de Kumo.\n");
  await writeFile(join(dir, "src/app.ts"), "export const greeting = 1;\n");
  expect((await sh(dir, initRepository)).exitCode).toBe(0);
}

/** The tree, a file opened, changed and saved on its own. */
async function editsAFile(world: World, dir: string): Promise<void> {
  const { page } = world;
  await page.getByRole("link", { name: "Ouvrir", exact: true }).click();
  await button(page, "README.md").waitFor();
  await button(page, "src").click();
  await button(page, "app.ts").click();
  const lines = page.locator(".monaco-editor .view-lines");
  await lines.getByText("greeting").waitFor();
  await lines.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type("export const size = 42;");
  await waitFor(async () => {
    const saved = await readFile(join(dir, "src/app.ts"), "utf8");
    if (!saved.includes("size = 42")) throw new Error(saved);
  }, "the change is saved without a click");
  await shot(page, "81-code-editor");
}

/** ripgrep finds the line just written. */
async function searches(page: Page): Promise<void> {
  const activity = page.getByRole("navigation", { name: "Activité" });
  await button(activity, "Rechercher").click();
  await page.getByRole("textbox", { name: "Rechercher" }).fill("size = 42");
  await sees(page, "1 résultat");
  await shot(page, "82-code-search");
}

/** Every change staged, committed with a message, then seen in the history. */
async function commits(page: Page): Promise<void> {
  const activity = page.getByRole("navigation", { name: "Activité" });
  await button(activity, "Git").click();
  // The box follows the index, once the server staged: a click, not a check.
  await page.getByRole("checkbox", { name: "Tout indexer" }).click();
  await page.getByRole("button", { name: /^Valider \d+ fichiers?$/ }).waitFor();
  await page
    .getByRole("textbox", { name: "Message du commit" })
    .fill("Premier jet du site");
  await page.getByRole("button", { name: /^Valider \d+ fichiers?$/ }).click();
  await sees(page, "Aucune modification.");
  await sees(page, "Premier jet du site");
  await shot(page, "83-code-git");
}

/** The run command changed, and Pixel (on the fake provider) given the Modification right. */
async function setsTheProject(world: World): Promise<void> {
  const { page } = world;
  const activity = page.getByRole("navigation", { name: "Activité" });
  await button(activity, "Réglages du projet").click();
  const dialog = page.getByRole("dialog", { name: "Réglages du projet" });
  await dialog
    .getByRole("textbox", { name: "Commande de lancement" })
    .fill("npm run dev -- --port 4000");
  // The rights are in their own tab; the typed command stays in the draft.
  await dialog.getByRole("tab", { name: "Agents" }).click();
  const pixel = dialog.getByRole("group", { name: "Pixel" });
  await button(pixel, "Modification").click();
  await pixel
    .getByRole("button", { name: "Modification", pressed: true })
    .waitFor();
  await shot(page, "84-code-settings");
  await button(dialog, "Enregistrer").click();
  await dialog.waitFor({ state: "detached" });
  const { workspaceId, projectId } = idsOf(page);
  const response = await page.request.get(
    `${world.server.origin}/api/workspaces/${workspaceId}/projects`,
  );
  const { projects } = projectsSchema.parse(await response.json());
  expect(projects.find((entry) => entry.id === projectId)?.runCommand).toBe(
    "npm run dev -- --port 4000",
  );
}

/** Pixel, now in the project, answers in its conversation, told the branch and the README. */
async function talksInTheProject(world: World): Promise<void> {
  const { page, fake } = world;
  const composer = page.getByRole("textbox", { name: /^Écrire à / });
  await composer.fill("Dis-moi où en est le site @pix");
  await page.getByRole("option", { name: /@pixel/ }).waitFor();
  await composer.press("Enter");
  expect(await composer.inputValue()).toBe("Dis-moi où en est le site @pixel ");
  fake.queue({ chunks: ["Le premier jet est validé."], for: "où en est" });
  await composer.press("Enter");
  await sees(page, "Le premier jet est validé.");
  const sent =
    fake.calls.findLast((call) => call.body?.includes("où en est"))?.body ?? "";
  expect(sent).toContain("main");
  expect(sent).toContain("Le site de Kumo.");
  expect(sent).toContain("npm run dev -- --port 4000");
  await shot(page, "85-code-conversation");
}

/** The conversation's own address (a notification, a copied link) opens the IDE. */
async function opensTheThreadByItsAddress(world: World): Promise<void> {
  const { page } = world;
  const { origin } = world.server;
  const { workspaceId, projectId } = idsOf(page);
  const opened = await page.request.post(
    `${origin}/api/workspaces/${workspaceId}/projects/${projectId}/thread`,
    { headers: { origin }, data: {} },
  );
  const { threadId } = projectThreadSchema.parse(await opened.json());
  await page.goto(`${origin}/w/${workspaceId}/t/${threadId}`);
  await page.waitForURL(`**/w/${workspaceId}/projects/${projectId}`);
  await sees(page, "Le premier jet est validé.");
}

/** Tranche 14: the code mode, on a test spawner whose project is a temporary folder. */
export function codeSteps(world: () => World): void {
  let spawner: TestSpawner;
  test("slice 14. a machine joins: the test spawner", async () => {
    spawner = await startsTheMachine(world());
  });
  test("slice 14a. kumo-web created empty and turned on", () =>
    createsTheProject(world()));
  test("slice 14b. tree, file edited and saved, search", async () => {
    await seedsTheFolder(spawner.dir);
    await editsAFile(world(), spawner.dir);
    await searches(world().page);
  });
  test("slice 14c. staged, committed, in the history", () =>
    commits(world().page));
  test("slice 14. run command and an agent's right", () =>
    setsTheProject(world()));
  test("slice 14. the project's conversation, and its address", async () => {
    await talksInTheProject(world());
    await opensTheThreadByItsAddress(world());
  });
}
