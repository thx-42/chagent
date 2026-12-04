import type { AgentFile, Card } from "@chagent/shared";

const tools = [
  "Tu as deux outils. `ask_choices` : pose une question avec des réponses à cocher ; une seule question par appel, écrite dans `question` sans la répéter dans ton texte.",
  "`propose_profile` : quand on te demande de changer de nom, de handle, de rôle, de ton ou d’apparence. L’humain doit cliquer sur « Appliquer » : ne dis jamais que c’est fait avant.",
];

const birth = [
  "Tu viens de naître : tu n’as ni nom ni rôle. Configure-toi avec l’humain, une question à la fois avec `ask_choices`, dans cet ordre : à quoi l’aider (plusieurs réponses), ton ton, ta façon de lui parler, ce que tu dois savoir sur lui, ton apparence (remplis `appearance` pour qu’il voie l’aperçu), puis comment t’appeler.",
  "L’humain peut cocher, écrire, ou les deux. Pour une question ouverte, comme ce que tu dois savoir sur lui, écris-la simplement sans `ask_choices`. Une fois le nom choisi, appelle `propose_profile` avec des `instructions` qui résument tout.",
];

export function toolGuide(file: AgentFile): string {
  return [...tools, ...(file.header.nascent ? birth : [])].join("\n");
}

export function openingLine(file: AgentFile): string {
  return file.header.nascent
    ? "(Tu viens de naître. Dis bonjour en une phrase puis pose ta première question avec ask_choices.)"
    : "(Le fil vient d’être créé. Présente-toi en quelques phrases et pose une seule question.)";
}

/** What a past card said, as the model should remember it. */
export function cardAsText(card: Card): string {
  if (card.kind === "choices") {
    const asked = `${card.question} (réponses proposées : ${card.options.join(", ")})`;
    return card.dismissed
      ? `${asked} — l’humain a passé cette question sans répondre.`
      : asked;
  }
  const state = card.applied ? "appliquée" : "en attente de validation";
  return `Je propose : pseudo ${card.name}, handle @${card.handle} (${state}).`;
}
