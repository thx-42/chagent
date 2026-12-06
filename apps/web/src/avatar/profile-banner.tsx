import { cn } from "../lib/cn.ts";

const bannerClass = "h-24 w-full rounded-t-md border-b border-line";

/** The wide image above a profile card; a tinted band without one. */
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
  return (
    <div
      aria-hidden="true"
      className={cn(
        bannerClass,
        hue === undefined && "bg-accent-soft",
        className,
      )}
      style={
        hue === undefined
          ? undefined
          : { backgroundColor: `hsl(${hue} 70% 86%)` }
      }
    />
  );
}
