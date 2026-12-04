import { readFile } from "node:fs/promises";
import { skillSchema, skillsSchema, workspaceSchema } from "@chagent/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { parseSkillFile } from "../skills/skill-file.ts";
import { skillFilePath } from "../skills/skill-store.ts";
import { createSignedInApp } from "./testing.ts";

const description = "Résumé de la réunion d'équipe";
const body = "# Réunion\n\n- Décisions : livrer vendredi\n- Accents : éàü\n";
let server: Awaited<ReturnType<typeof createSignedInApp>>;
let workspaceId: string;

beforeAll(async () => {
  server = await createSignedInApp();
  const response = await server.browser.post("/api/workspaces", {
    name: "Maison",
    icon: "M",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  workspaceId = workspaceSchema.parse(await response.json()).id;
});

afterAll(async () => {
  await server.cleanup();
});

function skillUrl(name: string): string {
  return `/api/workspaces/${workspaceId}/skills/${encodeURIComponent(name)}`;
}

function saveSkill(name: string, input: { description: string; body: string }) {
  return server.browser.get(skillUrl(name), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

test("creates, lists, reads and updates a skill on disk", async () => {
  const created = await saveSkill("resume-reunion", { description, body });
  expect(created.status).toBe(200);
  expect(skillSchema.parse(await created.json())).toEqual({
    name: "resume-reunion",
    description,
    body,
  });

  const listed = await server.browser.get(
    `/api/workspaces/${workspaceId}/skills`,
  );
  expect(skillsSchema.parse(await listed.json())).toEqual({
    skills: [{ name: "resume-reunion", description }],
  });

  const read = await server.browser.get(skillUrl("resume-reunion"));
  expect(skillSchema.parse(await read.json())).toEqual({
    name: "resume-reunion",
    description,
    body,
  });

  const file = await readFile(
    skillFilePath(server.dataDir, workspaceId, "resume-reunion"),
    "utf8",
  );
  expect(
    file.startsWith(
      `---\nname: resume-reunion\ndescription: ${description}\n---\n`,
    ),
  ).toBe(true);
  expect(file.endsWith(body)).toBe(true);

  const updated = await saveSkill("resume-reunion", {
    description: "Compte rendu de la réunion",
    body,
  });
  expect(skillSchema.parse(await updated.json())).toMatchObject({
    description: "Compte rendu de la réunion",
    body,
  });
});

test("deletes the whole skill folder, then answers 404", async () => {
  await saveSkill("notes", { description: "Notes", body: "à retenir" });
  const removed = await server.browser.get(skillUrl("notes"), {
    method: "DELETE",
  });
  expect(removed.status).toBe(204);
  expect((await server.browser.get(skillUrl("notes"))).status).toBe(404);
});

test("rejects an invalid skill name", async () => {
  const response = await saveSkill("Mauvais Nom", {
    description,
    body: "",
  });
  expect(response.status).toBe(400);
});

test("answers 404 for an unknown workspace", async () => {
  const response = await server.browser.get("/api/workspaces/inconnu/skills");
  expect(response.status).toBe(404);
});

test("refuses an unclosed skill header", () => {
  expect(() =>
    parseSkillFile("---\nname: essai\ndescription: Essai\n"),
  ).toThrow(expect.objectContaining({ code: "SKILL_FILE_INVALID" }));
});
