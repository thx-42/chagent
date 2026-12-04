export function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      role="status"
      aria-label={`${count} message${count > 1 ? "s" : ""} non lu${count > 1 ? "s" : ""}`}
      className="inline-flex min-w-5 items-center justify-center rounded-full border border-ink bg-accent px-1.5 py-0.5 font-mono text-xs font-bold text-accent-ink"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
