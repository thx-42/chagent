import { useTranslation } from "react-i18next";
import { errorText } from "../../settings/errors.ts";
import type { useProjectPorts } from "./run-queries.ts";

/** The ports listening in the container: not clickable until the project's browser comes. */
export function PortsView({
  ports,
}: {
  ports: ReturnType<typeof useProjectPorts>;
}) {
  const { t } = useTranslation("projects");
  if (ports.isError) {
    return (
      <p role="alert" className="px-3.5 py-2 text-danger text-sm">
        {errorText(ports.error)}
      </p>
    );
  }
  const list = ports.data?.ports ?? [];
  if (ports.data !== undefined && list.length === 0) {
    return <p className="t3 px-3.5 py-2 text-sm">{t("ide.ports.none")}</p>;
  }
  return (
    <ul className="min-h-0 flex-1 overflow-auto px-2 py-1.5">
      {list.map((entry) => (
        <li
          key={entry.port}
          className="flex h-8 items-center gap-3 rounded-xs px-2 text-[13px]"
        >
          <span className="dot size-1.5" />
          <span className="mono num w-14 text-ink">{entry.port}</span>
          <span className="mono t3 min-w-0 flex-1 truncate text-xs">
            {entry.address}
          </span>
          <span className="t3 text-xs">{t("ide.ports.listening")}</span>
        </li>
      ))}
    </ul>
  );
}
