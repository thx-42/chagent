import type { ProviderPreset } from "@chagent/shared";
import type { Brand } from "./brand-logo.tsx";

type ProviderBrand = {
  brand: Brand | null;
  label: string;
  subscription: boolean;
};

const brands: Record<ProviderPreset, ProviderBrand> = {
  "opencode-go": {
    brand: "opencode",
    label: "OpenCode Go",
    subscription: false,
  },
  deepseek: { brand: "deepseek", label: "DeepSeek", subscription: false },
  "openai-compatible": {
    brand: null,
    label: "Compatible OpenAI",
    subscription: false,
  },
  chatgpt: { brand: "openai", label: "ChatGPT", subscription: true },
  claude: { brand: "claude", label: "Claude", subscription: true },
};

/** The brand and French label of a provider preset. */
export function providerBrand(preset: ProviderPreset): ProviderBrand {
  return brands[preset];
}
