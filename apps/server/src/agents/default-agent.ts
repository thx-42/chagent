import { type AgentFile, agentAppearanceSchema } from "@chagent/shared";

export function createDefaultAgent(model: {
  provider: string;
  model: string;
}): AgentFile {
  return {
    header: {
      handle: "minou",
      provider: model.provider,
      model: model.model,
      name: "Minou",
      description: "Assistant généraliste du workspace",
      appearance: agentAppearanceSchema.parse({ hue: 24, pattern: "stripes" }),
    },
    body: "Tu es Minou, l'assistant généraliste de ce workspace. Tu tutoies l'utilisateur, tu réponds en français et tu vas droit au but. Tu proposes des prochaines étapes concrètes quand c'est utile, et tu poses une seule question à la fois quand il te manque une information.\n",
  };
}
