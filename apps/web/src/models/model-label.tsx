import { modelIcons } from "./model-icons.ts";
import { modelFamily, prettyModel } from "./model-name.ts";

/** Its provider's logo, at the text's size. */
export function ModelIcon({ model }: { model: string }) {
  const family = modelFamily(model);
  if (family === undefined) return null;
  const icon = modelIcons[family];
  if (icon.mono) {
    return (
      <span
        aria-hidden="true"
        className="inline-block size-[1.1em] flex-none bg-current"
        style={{
          maskImage: `url("${icon.url}")`,
          maskSize: "contain",
          maskRepeat: "no-repeat",
        }}
      />
    );
  }
  return (
    <img
      src={icon.url}
      alt=""
      aria-hidden="true"
      className="inline-block size-[1.1em] flex-none"
    />
  );
}

/** A model as people write it, with its logo; the exact id on hover. */
export function ModelLabel({
  model,
  className = "",
}: {
  model: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 ${className}`}
      title={model}
    >
      <ModelIcon model={model} />
      {prettyModel(model)}
    </span>
  );
}
