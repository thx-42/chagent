import { createAgentSchema } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  type AgentAnswers,
  buildAgent,
  initialAgentAnswers,
  previewFile,
} from "./agent-draft.ts";

const answers: AgentAnswers = {
  ...initialAgentAnswers,
  name: "Minou",
  handle: "minou",
  missions: ["Agenda", "Code"],
  otherMission: "Préparer mes repas",
  tone: "Pince-sans-rire",
  length: "Courtes",
  address: "Vouvoiement",
  initiative: "Prend les devants",
  context: "Je vis à Lyon.",
  provider: "deepseek",
  model: "deepseek-v4.1-flash",
  hue: 200,
  pattern: "stripes",
};

describe("buildAgent", () => {
  it("produces a body accepted by createAgentSchema", () => {
    const agent = buildAgent(answers);
    expect(createAgentSchema.safeParse(agent).success).toBe(true);
    expect(agent.description).toBe("Agenda · Code · Préparer mes repas");
    expect(agent.appearance).toEqual({ hue: 200, pattern: "stripes" });
  });

  it("writes the answers into the system body", () => {
    const body = buildAgent(answers).body;
    expect(body).toContain("Tu es Minou");
    expect(body).toContain("- Agenda");
    expect(body).toContain("Ton : Pince-sans-rire.");
    expect(body).toContain("Vouvoiement, en Français.");
    expect(body).toContain("Initiative : Prend les devants.");
    expect(body).toContain("Je vis à Lyon.");
  });

  it("truncates a long description to 280 characters", () => {
    const agent = buildAgent({
      ...answers,
      missions: [],
      otherMission: "x".repeat(1000),
    });
    expect(agent.description).toHaveLength(280);
    expect(agent.description.endsWith("…")).toBe(true);
    expect(createAgentSchema.safeParse(agent).success).toBe(true);
  });

  it("renders the .md preview in the shape of the agent file", () => {
    const file = previewFile(buildAgent(answers));
    expect(file.startsWith('---\nhandle: "minou"\nprovider: "deepseek"')).toBe(
      true,
    );
    expect(file).toContain("appearance: { hue: 200, pattern: stripes }");
    expect(file).toContain("\n---\n\nTu es Minou");
  });
});
