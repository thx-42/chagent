/** The characters that open the menu in the input (D-048 to D-050). */
export type TriggerChar = "/" | "@" | "#" | "$";

export type Trigger = {
  char: TriggerChar;
  /** What follows the character, up to the caret. */
  query: string;
  /** Where the character is in the text. */
  start: number;
};

const chars = new Set<string>(["/", "@", "#", "$"]);

/**
 * The word being typed at the caret, when it starts with a trigger character.
 * A command (/) only counts at the start of the message.
 */
export function findTrigger(text: string, caret: number): Trigger | undefined {
  const before = text.slice(0, caret);
  const start = Math.max(
    before.lastIndexOf(" "),
    before.lastIndexOf("\n"),
    before.lastIndexOf("\t"),
  );
  const word = before.slice(start + 1);
  const char = word[0];
  if (char === undefined || !chars.has(char)) return undefined;
  if (char === "/" && start !== -1) return undefined;
  return { char: char as TriggerChar, query: word.slice(1), start: start + 1 };
}

/** The text once the word at the caret is replaced by the chosen token. */
export function applyToken(
  text: string,
  trigger: Trigger,
  caret: number,
  token: string,
): { text: string; caret: number } {
  const head = `${text.slice(0, trigger.start)}${token} `;
  return { text: `${head}${text.slice(caret)}`, caret: head.length };
}

export type Command = { name: string; hint: string };

/** Commands handled by chagent, not sent to the model as such (D-050). */
export const commands: Command[] = [
  { name: "plan", hint: "Un plan d’abord : l’agent n’agit qu’une fois lancé" },
  { name: "usage", hint: "Quotas et jetons de l’agent (vu par toi seul)" },
  { name: "stats", hint: "Les chiffres de ce fil (vu par toi seul)" },
];

/** A command typed alone that chagent answers itself. */
export function localCommand(text: string): "usage" | "stats" | undefined {
  const typed = text.trim();
  if (typed === "/usage") return "usage";
  if (typed === "/stats") return "stats";
  return undefined;
}
