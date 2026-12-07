import { currentLocale } from "../../../i18n/i18n.ts";
import { timeAgo } from "./git-model.ts";

/** "4 minutes ago", "yesterday"… in the interface language; the exact date on hover. */
export function RelativeTime({ date }: { date: string }) {
  const { value, unit } = timeAgo(date, Date.now());
  const format = new Intl.RelativeTimeFormat(currentLocale(), {
    numeric: "auto",
    style: "short",
  });
  const exact = new Date(date);
  return (
    <time
      dateTime={date}
      title={
        Number.isNaN(exact.getTime())
          ? undefined
          : exact.toLocaleString(currentLocale())
      }
    >
      {format.format(value, unit)}
    </time>
  );
}
