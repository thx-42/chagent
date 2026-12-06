import { expect, test } from "vitest";
import { answered, button, openWorkspace, sees, shot } from "./actions.ts";
import type { World } from "./world.ts";

const hello = "Je te suivrai partout.";

/** A personal agent born here visits another workspace. */
async function takesAPersonalAgentAlong(world: World): Promise<void> {
  const { page, fake } = world;
  const { origin } = world.server;
  await page.goto(origin);
  await openWorkspace(page);
  await page.waitForURL(/\/w\//);
  const home = new URL(page.url()).pathname.split("/")[2] ?? "";
  await page.goto(`${origin}/welcome/${home}/agent`);
  await page.getByRole("radio", { name: /^Personnel/ }).check();
  await page.locator("select").nth(0).selectOption({ index: 1 });
  await page.locator("select").nth(1).selectOption("demo");
  await shot(page, "t9-personal-choice");
  fake.queue({ chunks: [hello] });
  await button(page, "Faire sa connaissance").click();
  await sees(page, hello);

  const other = await page.evaluate(async () => {
    const response = await fetch("/api/workspaces", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Bureau",
        icon: "B",
        locale: "fr",
        timezone: "Europe/Paris",
      }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.goto(`${origin}/w/${other}`);
  // Its row in the member list: avatar, name, status and tag.
  await page
    .getByRole("button", { name: /Nouvel agent.+agent$/i })
    .first()
    .click();
  const card = page.getByRole("dialog", { name: /Nouvel agent/ });
  await card.getByText("Personnel", { exact: true }).waitFor();
  await card.getByText(/^En visite/).waitFor();
  await shot(page, "t9-personal-visiting");
  await card.getByRole("button", { name: "Envoyer un message" }).click();
  await page.waitForURL(new RegExp(`/w/${home}/t/`));
  await answered(page, hello);
  expect(page.url()).toContain(home);
}

export function personalSteps(world: () => World): void {
  test("slice 9: a personal agent follows its human", () =>
    takesAPersonalAgentAlong(world()));
}
