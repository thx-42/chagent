import type { CSSProperties } from "react";
import { cn } from "../lib/cn.ts";

const bannerClass = "h-24 w-full rounded-t-md border-b border-line";

/**
 * The wide image above a profile; without one, dark grey fading to near-black, the cat's
 * hue glowing in dither from a corner and the bottom dissolving (D-146).
 */
export function ProfileBanner({
  url,
  hue,
  className,
}: {
  url: string | null;
  hue: number | undefined;
  className?: string | undefined;
}) {
  if (url !== null) {
    return (
      <img
        src={url}
        alt=""
        aria-hidden="true"
        className={cn(bannerClass, "object-cover", className)}
      />
    );
  }
  const glow = hue === undefined ? "var(--accent)" : `hsl(${hue} 70% 60%)`;
  return (
    <div
      aria-hidden="true"
      className={cn(bannerClass, "banner", className)}
      style={{ "--glow": glow } as CSSProperties}
    >
      <span className="fade fade-radial o-15 -left-20 -top-48 [--fade:var(--glow)]" />
      <span className="fade fade-up" />
    </div>
  );
}
