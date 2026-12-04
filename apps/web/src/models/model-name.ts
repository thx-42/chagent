/** How brands and common words are written in model names. */
const words: Record<string, string> = {
  air: "Air",
  chat: "Chat",
  claude: "Claude",
  codestral: "Codestral",
  codex: "Codex",
  coder: "Coder",
  command: "Command",
  deepseek: "DeepSeek",
  devstral: "Devstral",
  doubao: "Doubao",
  ernie: "ERNIE",
  exp: "Exp",
  fable: "Fable",
  flash: "Flash",
  gemini: "Gemini",
  gemma: "Gemma",
  glm: "GLM",
  gpt: "GPT",
  grok: "Grok",
  haiku: "Haiku",
  hunyuan: "Hunyuan",
  instruct: "Instruct",
  kimi: "Kimi",
  latest: "Latest",
  lite: "Lite",
  llama: "Llama",
  longcat: "LongCat",
  magistral: "Magistral",
  max: "Max",
  mimo: "MiMo",
  minimax: "MiniMax",
  mini: "Mini",
  ministral: "Ministral",
  mistral: "Mistral",
  mixtral: "Mixtral",
  nano: "Nano",
  opus: "Opus",
  oss: "OSS",
  phi: "Phi",
  plus: "Plus",
  preview: "Preview",
  pro: "Pro",
  qwen: "Qwen",
  qwq: "QwQ",
  reasoner: "Reasoner",
  sonar: "Sonar",
  sonnet: "Sonnet",
  thinking: "Thinking",
  turbo: "Turbo",
  vl: "VL",
};

/** The Claude CLI's short model names, used alone and lowercase. */
const claudeAliases: Record<string, string> = {
  sonnet: "Claude Sonnet",
  opus: "Claude Opus",
  haiku: "Claude Haiku",
  fable: "Claude Fable",
};

function claudeAlias(name: string): string | undefined {
  return Object.hasOwn(claudeAliases, name) ? claudeAliases[name] : undefined;
}

function word(token: string): string {
  const lower = token.toLowerCase();
  const known = words[lower];
  if (known) return known;
  // A brand glued to its version: qwen3, llama3.1.
  const glued = /^([a-z]+)(\d[\w.]*)$/.exec(lower);
  const brand = glued?.[1] === undefined ? undefined : words[glued[1]];
  if (brand && glued?.[2]) return `${brand}${glued[2]}`;
  // Sizes and generations: 8b, a22b, k2.
  if (/^[ak]?\d+(\.\d+)?[bkm]?$/.test(lower) && /[a-z]/.test(lower)) {
    return lower.toUpperCase();
  }
  // Versions stay as written: v4.1, 4o, o3.
  if (/^(v|o)?\d/.test(lower)) return lower;
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/**
 * A model id as people write it: « deepseek-v4.1-flash » becomes
 * « DeepSeek v4.1 Flash », « gpt-4o-mini » becomes « GPT-4o Mini ».
 */
export function prettyModel(id: string): string {
  const [name = id, tag] = (id.split("/").at(-1) ?? id).split(":");
  if (tag === undefined) {
    const alias = claudeAlias(name);
    if (alias) return alias;
  }
  const tokens = name
    .split(/[-_\s]+/)
    .filter((token) => token !== "" && !/^\d{8}$/.test(token));
  const parts: string[] = [];
  for (const token of tokens) {
    const previous = parts.at(-1);
    if (previous === "GPT") {
      parts[parts.length - 1] = `GPT-${word(token)}`;
    } else if (previous && /^\d+$/.test(token) && /\d$/.test(previous)) {
      // claude-sonnet-4-5: 4.5.
      parts[parts.length - 1] = `${previous}.${token}`;
    } else {
      parts.push(word(token));
    }
  }
  if (tag) parts.push(word(tag));
  return parts.join(" ") || id;
}

export type ModelFamily =
  | "claude"
  | "cohere"
  | "deepseek"
  | "doubao"
  | "gemini"
  | "gemma"
  | "grok"
  | "hunyuan"
  | "kimi"
  | "longcat"
  | "meta"
  | "microsoft"
  | "mimo"
  | "minimax"
  | "mistral"
  | "openai"
  | "perplexity"
  | "qwen"
  | "wenxin"
  | "zhipu";

const families: [RegExp, ModelFamily][] = [
  [/^deepseek/, "deepseek"],
  [/^(gpt|chatgpt|codex|o\d)/, "openai"],
  [/^claude/, "claude"],
  [/^gemini/, "gemini"],
  [/^gemma/, "gemma"],
  [/^(qwen|qwq)/, "qwen"],
  [/^(kimi|moonshot)/, "kimi"],
  [/^(glm|chatglm)/, "zhipu"],
  [
    /^(mistral|mixtral|codestral|devstral|magistral|ministral|pixtral)/,
    "mistral",
  ],
  [/^llama/, "meta"],
  [/^grok/, "grok"],
  [/^(minimax|abab)/, "minimax"],
  [/^mimo/, "mimo"],
  [/^longcat/, "longcat"],
  [/^doubao/, "doubao"],
  [/^hunyuan/, "hunyuan"],
  [/^phi/, "microsoft"],
  [/^(command|c4ai)/, "cohere"],
  [/^sonar/, "perplexity"],
  [/^ernie/, "wenxin"],
];

/** Whose model it is, to show its logo; undefined when unknown. */
export function modelFamily(id: string): ModelFamily | undefined {
  const raw = id.split("/").at(-1) ?? id;
  if (claudeAlias(raw) !== undefined) return "claude";
  const name = raw.toLowerCase();
  return families.find(([pattern]) => pattern.test(name))?.[1];
}
