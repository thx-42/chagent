// Provider logos, served as files: the CSP allows no data: images.
// Mono logos are drawn in the text colour, so they read in both themes.
import claude from "@lobehub/icons-static-svg/icons/claude-color.svg?no-inline";
import cohere from "@lobehub/icons-static-svg/icons/cohere-color.svg?no-inline";
import deepseek from "@lobehub/icons-static-svg/icons/deepseek-color.svg?no-inline";
import doubao from "@lobehub/icons-static-svg/icons/doubao-color.svg?no-inline";
import gemini from "@lobehub/icons-static-svg/icons/gemini-color.svg?no-inline";
import gemma from "@lobehub/icons-static-svg/icons/gemma-color.svg?no-inline";
import grok from "@lobehub/icons-static-svg/icons/grok.svg?no-inline";
import hunyuan from "@lobehub/icons-static-svg/icons/hunyuan-color.svg?no-inline";
import kimi from "@lobehub/icons-static-svg/icons/kimi-color.svg?no-inline";
import longcat from "@lobehub/icons-static-svg/icons/longcat-color.svg?no-inline";
import meta from "@lobehub/icons-static-svg/icons/meta-color.svg?no-inline";
import microsoft from "@lobehub/icons-static-svg/icons/microsoft-color.svg?no-inline";
import minimax from "@lobehub/icons-static-svg/icons/minimax-color.svg?no-inline";
import mistral from "@lobehub/icons-static-svg/icons/mistral-color.svg?no-inline";
import openai from "@lobehub/icons-static-svg/icons/openai.svg?no-inline";
import perplexity from "@lobehub/icons-static-svg/icons/perplexity-color.svg?no-inline";
import qwen from "@lobehub/icons-static-svg/icons/qwen-color.svg?no-inline";
import wenxin from "@lobehub/icons-static-svg/icons/wenxin-color.svg?no-inline";
import mimo from "@lobehub/icons-static-svg/icons/xiaomimimo.svg?no-inline";
import zhipu from "@lobehub/icons-static-svg/icons/zhipu-color.svg?no-inline";
import type { ModelFamily } from "./model-name.ts";

export const modelIcons: Record<ModelFamily, { url: string; mono: boolean }> = {
  claude: { url: claude, mono: false },
  cohere: { url: cohere, mono: false },
  deepseek: { url: deepseek, mono: false },
  doubao: { url: doubao, mono: false },
  gemini: { url: gemini, mono: false },
  gemma: { url: gemma, mono: false },
  hunyuan: { url: hunyuan, mono: false },
  kimi: { url: kimi, mono: false },
  longcat: { url: longcat, mono: false },
  meta: { url: meta, mono: false },
  microsoft: { url: microsoft, mono: false },
  minimax: { url: minimax, mono: false },
  mistral: { url: mistral, mono: false },
  perplexity: { url: perplexity, mono: false },
  qwen: { url: qwen, mono: false },
  wenxin: { url: wenxin, mono: false },
  zhipu: { url: zhipu, mono: false },
  grok: { url: grok, mono: true },
  mimo: { url: mimo, mono: true },
  openai: { url: openai, mono: true },
};
