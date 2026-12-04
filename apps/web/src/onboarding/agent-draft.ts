import type { AgentAppearance, CreateAgent } from "@chagent/shared";

export const MISSION_OPTIONS = [
  "Organisation du quotidien",
  "Voyages et démarches",
  "Mails",
  "Agenda",
  "Écriture",
  "Recherche",
  "Code",
  "Finances perso",
  "Apprendre",
] as const;

export const TONES = ["Chaleureux", "Neutre", "Pince-sans-rire"] as const;
export const LENGTHS = ["Courtes", "Équilibrées", "Détaillées"] as const;
export const ADDRESSES = ["Tutoiement", "Vouvoiement"] as const;
export const INITIATIVES = [
  "Attend qu’on lui demande",
  "Propose des idées",
  "Prend les devants",
] as const;

export const PATTERNS: {
  value: AgentAppearance["pattern"];
  label: string;
}[] = [
  { value: "solid", label: "Uni" },
  { value: "stripes", label: "Rayures" },
  { value: "spots", label: "Taches" },
];

export type AgentAnswers = {
  name: string;
  handle: string;
  missions: string[];
  otherMission: string;
  tone: (typeof TONES)[number];
  length: (typeof LENGTHS)[number];
  address: (typeof ADDRESSES)[number];
  initiative: (typeof INITIATIVES)[number];
  language: string;
  context: string;
  provider: string;
  model: string;
  hue: number;
  pattern: AgentAppearance["pattern"];
};

export const initialAgentAnswers: AgentAnswers = {
  name: "",
  handle: "",
  missions: [],
  otherMission: "",
  tone: "Chaleureux",
  length: "Équilibrées",
  address: "Tutoiement",
  initiative: "Propose des idées",
  language: "Français",
  context: "",
  provider: "",
  model: "",
  hue: 24,
  pattern: "solid",
};

/** Missions chosen in the form, in order, without blanks. */
export function chosenMissions(answers: AgentAnswers): string[] {
  return [...answers.missions, answers.otherMission.trim()].filter(
    (mission) => mission !== "",
  );
}

function shortDescription(missions: string[]): string {
  if (missions.length === 0) return "Assistant généraliste du workspace";
  const description = missions.join(" · ");
  return description.length <= 280
    ? description
    : `${description.slice(0, 279)}…`;
}

/** Writes the French system prompt that becomes the agent's .md body. */
export function agentBody(answers: AgentAnswers): string {
  const name = answers.name.trim() || "l’agent principal";
  const missions = chosenMissions(answers);
  const language = answers.language.trim() || "français";
  const lines = [
    `Tu es ${name}, l’agent principal du workspace chagent.`,
    "",
    "## Rôle",
    missions.length === 0
      ? "Tu es un assistant généraliste, disponible pour toute demande."
      : "Tu aides sur les missions suivantes :",
    ...missions.map((mission) => `- ${mission}`),
    "",
    "## Personnalité",
    `Ton : ${answers.tone}.`,
    `Longueur des réponses : ${answers.length}.`,
    `Adresse : ${answers.address}, en ${language}.`,
    `Initiative : ${answers.initiative}.`,
  ];
  const context = answers.context.trim();
  if (context !== "") {
    lines.push("", "## Ce que tu sais sur moi", context);
  }
  return lines.join("\n");
}

/** Turns the answers into the body sent to POST /agents. */
export function buildAgent(answers: AgentAnswers): CreateAgent {
  const missions = chosenMissions(answers);
  return {
    handle: answers.handle.trim(),
    name: answers.name.trim(),
    description: shortDescription(missions),
    appearance: { hue: answers.hue, pattern: answers.pattern },
    provider: answers.provider,
    model: answers.model,
    body: agentBody(answers),
  };
}

/** The .md file preview: YAML front matter followed by the system prompt. */
export function previewFile(agent: CreateAgent): string {
  const quoted = JSON.stringify;
  const { hue, pattern } = agent.appearance;
  return [
    "---",
    `handle: ${quoted(agent.handle)}`,
    `provider: ${quoted(agent.provider)}`,
    `model: ${quoted(agent.model)}`,
    `name: ${quoted(agent.name)}`,
    `description: ${quoted(agent.description)}`,
    `appearance: { hue: ${hue}, pattern: ${pattern} }`,
    "---",
    "",
    agent.body,
  ].join("\n");
}
