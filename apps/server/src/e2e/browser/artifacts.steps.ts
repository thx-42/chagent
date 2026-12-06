import type { Page } from "playwright";
import { expect } from "vitest";
import {
  answered,
  button,
  conversation,
  openWorkspace,
  sees,
  shot,
  write,
} from "./actions.ts";
import { openPixel } from "./memory.steps.ts";
import { type World, watch } from "./world.ts";

const title = "Quittances de loyer";

/** A small app that counts its receipts with `chagent.storage`. */
const app = `<!doctype html><html><head><meta name="viewport" content="width=device-width">
<title>${title}</title></head><body><h1>${title}</h1>
<p id="count">…</p><button id="add">Ajouter</button>
<script src="app.js"></script></body></html>`;
const script = `const shown = document.getElementById("count");
const show = (n) => { shown.textContent = "Quittances : " + n; };
chagent.storage.get("count").then((n) => show(n ?? 0));
document.getElementById("add").onclick = async () => {
  const n = ((await chagent.storage.get("count")) ?? 0) + 1;
  await chagent.storage.set("count", n);
  show(n);
};`;

const frameOf = (page: Page) => page.frameLocator(`iframe[title="${title}"]`);

/** Tranche 10, 1-4: Pixel makes an app, Teo uses it, shares it by link. */
export async function makesAndSharesAnApp(world: World): Promise<void> {
  const { page, fake } = world;
  await openPixel(page, world);
  fake.queue(
    {
      chunks: ["Je m'y mets."],
      tool: {
        name: "begin_artifact",
        input: { title: title, kind: "app", plan: "Une page." },
      },
    },
    {
      chunks: [],
      tool: {
        name: "create_artifact",
        input: {
          title,
          files: [
            { path: "index.html", content: app },
            { path: "app.js", content: script },
          ],
        },
      },
    },
    { chunks: ["Voilà l'application."] },
  );
  await write(page, "Fais-moi une application de quittances.");
  await answered(page, "Voilà l'application.");
  await sees(page, "Mode création d'artefact");
  await sees(page, "Application · v1");
  const panel = page.getByRole("region", { name: `Artefact « ${title} »` });
  await panel.waitFor();
  // A member's data is kept on the server, through the bridge.
  await frameOf(page).getByText("Quittances : 0").waitFor();
  await frameOf(page).getByRole("button", { name: "Ajouter" }).click();
  await frameOf(page).getByText("Quittances : 1").waitFor();
  await shot(page, "t10-app-panel");
  await button(panel, "Partager").click();
  const shared = page.waitForResponse(
    (response) => response.request().method() === "PATCH" && response.ok(),
  );
  await panel
    .getByRole("radio", { name: /Tout le monde, avec le lien/ })
    .check();
  await shared;
  const link = await panel
    .getByRole("link", { name: "Ouvrir seul" })
    .getAttribute("href");
  expect(link).toMatch(/^\/a\/[A-Za-z0-9]+$/);

  // A visitor without an account: the app alone, its data in their browser.
  const stranger = await world.browser.newContext({ locale: "fr-FR" });
  const visitor = await watch(stranger, world.problems);
  await visitor.goto(`${world.server.origin}${link}`);
  await sees(visitor, "Fait avec chagent");
  await frameOf(visitor).getByText("Quittances : 0").waitFor();
  await frameOf(visitor).getByRole("button", { name: "Ajouter" }).click();
  await frameOf(visitor).getByText("Quittances : 1").waitFor();
  await visitor.reload();
  await frameOf(visitor).getByText("Quittances : 1").waitFor();
  await shot(visitor, "t10-public-link");
  await stranger.close();

  await openWorkspace(page);
  await page.getByRole("link", { name: "Artefacts", exact: true }).click();
  await sees(page, title);
  await sees(page, "● Public");
  await shot(page, "t10-artifacts-page");
}

const canvas = {
  boards: [
    {
      file: "home.html",
      title: "Accueil · bureau",
      x: 0,
      y: 0,
      w: 1280,
      h: 800,
    },
    {
      file: "phone.html",
      title: "Accueil · téléphone",
      x: 1360,
      y: 0,
      w: 390,
      h: 844,
    },
  ],
};

/** Tranche 10, 6: a design on its canvas; a pin wakes Pixel. */
export async function commentsADesign(world: World): Promise<void> {
  const { page, fake } = world;
  await openPixel(page, world);
  fake.queue(
    {
      chunks: ["Je m'y mets."],
      tool: {
        name: "begin_artifact",
        input: { title: "Site du cabinet", kind: "design", plan: "Une page." },
      },
    },
    {
      chunks: [],
      tool: {
        name: "create_artifact",
        input: {
          title: "Site du cabinet",
          kind: "design",
          files: [
            { path: "canvas.json", content: JSON.stringify(canvas) },
            { path: "home.html", content: "<h1>Cabinet Lemoine</h1>" },
            { path: "phone.html", content: "<h1>Lemoine</h1>" },
          ],
        },
      },
    },
    { chunks: ["Voici deux plans."] },
  );
  await write(page, "Dessine le site du cabinet.");
  await answered(page, "Voici deux plans.");
  const panel = page.getByRole("region", {
    name: "Artefact « Site du cabinet »",
  });
  await button(panel, "Accueil · bureau").waitFor();
  await panel.getByText("Accueil · téléphone").first().waitFor();
  await button(panel, "Commenter").click();
  await button(panel, "Accueil · bureau").click();
  fake.queue({ chunks: ["Je grossis le titre."] });
  await panel.getByLabel("Commenter").fill("Le titre est trop petit.");
  await button(panel, "Envoyer").click();
  await answered(page, "Je grossis le titre.");
  await sees(page, /Le titre est trop petit/);
  await shot(page, "t10-design-comment");
}

/** The error the broken page below throws on purpose. */
export const brokenProbe = "drawGlobe is not defined";

/** Tranche 10: a page that fails while running goes back to Pixel to fix. */
export async function handsBackABrokenPage(world: World): Promise<void> {
  const { page, fake } = world;
  await openPixel(page, world);
  const broken = `<!doctype html><title>Visas</title><body><h1>Visas</h1>
<script>drawGlobe();</script></body>`;
  fake.queue(
    {
      chunks: ["Je fais la carte des visas."],
      tool: {
        name: "begin_artifact",
        input: { title: "Visas", plan: "Un globe des visas." },
      },
    },
    {
      chunks: [],
      tool: {
        name: "create_artifact",
        input: {
          title: "Visas",
          files: [{ path: "index.html", content: broken }],
        },
      },
    },
    { chunks: ["La carte est prête."] },
  );
  await write(page, "Fais une carte des visas.");
  await answered(page, "La carte est prête.");
  // The announcement is its own message, above creation mode.
  await conversation(page)
    .getByText("Je fais la carte des visas.", { exact: true })
    .waitFor();
  const panel = page.getByRole("region", { name: "Artefact « Visas »" });
  await panel.getByText("La page a rencontré 1 erreur.").waitFor();
  fake.queue({ chunks: ["Je corrige drawGlobe."] });
  await button(panel, "Demander à l'agent de corriger").click();
  await answered(page, "Je corrige drawGlobe.");
  await sees(page, brokenProbe);
  await shot(page, "t10-fix-request");
}
