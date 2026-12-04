// Provider logos, served as files: the CSP allows no data: images.
// Mono logos are drawn in the text colour, so they read in both themes.
import anthropic from "@lobehub/icons-static-svg/icons/anthropic.svg?no-inline";
import claude from "@lobehub/icons-static-svg/icons/claude-color.svg?no-inline";
import codex from "@lobehub/icons-static-svg/icons/codex-color.svg?no-inline";
import deepseek from "@lobehub/icons-static-svg/icons/deepseek-color.svg?no-inline";
import inception from "@lobehub/icons-static-svg/icons/inception.svg?no-inline";
import openai from "@lobehub/icons-static-svg/icons/openai.svg?no-inline";
import opencode from "@lobehub/icons-static-svg/icons/opencode.svg?no-inline";
import openrouter from "@lobehub/icons-static-svg/icons/openrouter.svg?no-inline";
import type { JSX } from "react";

export type Brand =
  | "openai"
  | "anthropic"
  | "claude"
  | "codex"
  | "opencode"
  | "deepseek"
  | "openrouter"
  | "inception";

const brands: Record<Brand, { url: string; mono: boolean }> = {
  openai: { url: openai, mono: true },
  anthropic: { url: anthropic, mono: true },
  claude: { url: claude, mono: false },
  codex: { url: codex, mono: false },
  opencode: { url: opencode, mono: true },
  deepseek: { url: deepseek, mono: false },
  openrouter: { url: openrouter, mono: true },
  inception: { url: inception, mono: true },
};

/** A logo file at the text's size; mono logos take the text colour. */
export function Logo({
  url,
  mono,
}: {
  url: string;
  mono: boolean;
}): JSX.Element {
  if (mono) {
    return (
      <span
        aria-hidden="true"
        className="inline-block size-[1.1em] flex-none bg-current"
        style={{
          maskImage: `url("${url}")`,
          maskSize: "contain",
          maskRepeat: "no-repeat",
        }}
      />
    );
  }
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      className="inline-block size-[1.1em] flex-none"
    />
  );
}

/** A brand's logo at the text's size; mono logos take the text colour. */
export function BrandLogo({ brand }: { brand: Brand }): JSX.Element {
  const icon = brands[brand];
  return <Logo url={icon.url} mono={icon.mono} />;
}
