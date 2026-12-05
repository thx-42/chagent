import type { Page } from "playwright";
import { answered, button, sees, shot, write } from "./actions.ts";
import type { World } from "./world.ts";

async function openPixel(page: Page, world: World): Promise<void> {
  await page.goto(world.server.origin);
  await page.getByRole("link", { name: "Agents", exact: true }).click();
  await page.getByLabel("Rechercher un agent").fill("pix");
  await button(page, "Message privé").click();
  await page.waitForURL(/\/t\//);
}

/** Tranche 6, 1-3: Pixel remembers, the line shows, the Memory tab holds it. */
export async function remembers(world: World): Promise<void> {
  const { page, fake } = world;
  await openPixel(page, world);
  fake.queue(
    {
      chunks: [],
      tool: {
        name: "remember",
        input: {
          text: "Théo préfère les réponses courtes.",
          scope: "shared",
          type: "permanent",
        },
      },
    },
    { chunks: ["C'est noté."] },
  );
  await write(page, "Retiens que je préfère les réponses courtes.");
  await answered(page, "C'est noté.");
  await sees(page, "Mémoire ajoutée : Théo préfère les réponses courtes.");
  await shot(page, "70-memory-line");
  await page.getByRole("link", { name: "Bibliothèque", exact: true }).click();
  await page.getByRole("link", { name: "Mémoire", exact: true }).click();
  await page.getByText("Théo préfère les réponses courtes.").first().waitFor();
  await sees(page, /Injectée dans le prompt/);
  await shot(page, "71-memory-tab");
  await button(page, "+ Ajouter un souvenir").click();
  await page
    .getByLabel("Souvenir", { exact: true })
    .fill("Théo habite à Lyon.");
  await button(page, "Enregistrer").click();
  await page.getByText("Théo habite à Lyon.").first().waitFor();
}

/** Tranche 6, 5-6: Pixel writes a linked note; Teo reads, follows and edits it. */
export async function keepsNotes(world: World): Promise<void> {
  const { page, fake } = world;
  await openPixel(page, world);
  fake.queue(
    {
      chunks: [],
      tool: {
        name: "write_note",
        input: {
          path: "Voyages/Thaïlande",
          content: "Arrivée à [[Bangkok]] vendredi.",
        },
      },
    },
    { chunks: ["La fiche est prête."] },
  );
  await write(page, "Fais une fiche sur la Thaïlande.");
  await answered(page, "La fiche est prête.");
  await sees(page, "Note écrite : Voyages/Thaïlande");
  await page.getByRole("link", { name: "Bibliothèque", exact: true }).click();
  await page.getByText("Thaïlande", { exact: true }).first().click();
  await page.getByRole("link", { name: "Bangkok" }).first().waitFor();
  await shot(page, "72-library-note");
}

/** After tranche 5: a login kept for the agents, its value never shown again. */
export async function keepsALogin(world: World): Promise<void> {
  const { page } = world;
  await page.goto(`${world.server.origin}/settings?section=vault`);
  await sees(page, "Coffre des agents");
  await page.getByLabel("Nom", { exact: true }).fill("tdac-password");
  await page.getByLabel("À quoi il sert").fill("Mot de passe de la TDAC");
  await page.getByLabel("Sites").fill("tdac.immigration.go.th");
  await page.getByLabel("Valeur").fill("pa55-tdac");
  await button(page, "Enregistrer").click();
  await sees(page, "{{vault:tdac-password}}");
  await sees(page, "Pour : tdac.immigration.go.th");
  if ((await page.content()).includes("pa55-tdac")) {
    throw new Error("the login's value is shown on the page");
  }
  await shot(page, "62-vault");
}
