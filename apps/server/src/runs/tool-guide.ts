import type { AgentFile, Card, UiCard } from "@chagent/shared";

const showUi = [
  '`show_ui` : quand une liste de choix ne suffit pas (formulaire, réglages, comparaison, démonstration). Composants A2UI 1.0 à plat, la racine a l’id « root », les enfants sont désignés par leur id. Une valeur est fixe, ou liée aux données par {"@path": "/champ"} ; ce que l’humain saisit met les données à jour.',
  "Composants et propriétés : Column et Row (children, justify, align), List (children, direction), Card (child), Tabs (tabs : [{title, child}]), Modal (trigger, content), Divider ; Text (text en Markdown, variant caption|body), Image (url, description), Icon (name), Video et AudioPlayer (url) ; Button (child : un Text, variant default|primary|borderless, action), TextField (label, value, placeholder, variant shortText|longText|number|obscured), CheckBox (label, value), ChoicePicker (label, options : [{label, value}], value : liste, variant mutuallyExclusive|multipleSelection, displayStyle checkbox|chips), Slider (label, min, max, value), DateTimeInput (label, value, enableDate, enableTime).",
  'Bouton : action = {"event": {"name": "envoyer", "context": {"nom": {"@path": "/nom"}}}}. Son clic t’envoie l’événement et son context comme un message de l’humain : termine ton tour juste après `show_ui`.',
];

const tools = [
  "Tes outils d’affichage. `ask_choices` : pose une question avec des réponses à cocher ; une seule question par appel, écrite dans `question` sans la répéter dans ton texte.",
  "`propose_profile` : quand on te demande de changer de nom, de handle, de rôle, de ton ou d’apparence. L’humain doit cliquer sur « Appliquer » : ne dis jamais que c’est fait avant.",
  ...showUi,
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
  if (card.kind === "ui") return uiAsText(card);
  const state = card.applied ? "appliquée" : "en attente de validation";
  return `Je propose : pseudo ${card.name}, handle @${card.handle} (${state}).`;
}

function uiAsText(card: UiCard): string {
  const shown = `J’ai affiché une interface${card.title ? ` « ${card.title} »` : ""} (${card.components.length} composants).`;
  return card.answer
    ? `${shown} L’humain y a envoyé « ${card.answer.action} ».`
    : shown;
}
