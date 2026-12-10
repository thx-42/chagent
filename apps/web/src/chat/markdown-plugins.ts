import { defaultRehypePlugins, type StreamdownProps } from "streamdown";

const { harden, ...others } = defaultRehypePlugins;
const [plugin, options] = harden as [unknown, Record<string, unknown>];

/**
 * Streamdown's defaults, but a refused link or picture keeps its own text: the
 * library otherwise writes « blocked » in English, whatever the language.
 */
export const markdownRehypePlugins = [
  ...Object.values(others),
  [
    plugin,
    { ...options, linkBlockPolicy: "text-only", imageBlockPolicy: "text-only" },
  ],
] as NonNullable<StreamdownProps["rehypePlugins"]>;
