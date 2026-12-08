import { type FormEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Screen } from "../../computer/screen.tsx";
import { cn } from "../../lib/cn.ts";
import { errorText } from "../../settings/errors.ts";
import { browserScreenUrl, useProjectBrowser } from "./browser-queries.ts";
import { Icon, paths } from "./icons.tsx";
import { useProjectPorts } from "./run-queries.ts";

type Ids = { workspaceId: string; projectId: string };

const FALLBACK_PORT = 5173;

/** The first listening port, once the list arrived; 5173 without any. */
function useFirstUrl(ids: Ids, enabled: boolean): string | undefined {
  const ports = useProjectPorts(ids.workspaceId, ids.projectId, enabled);
  if (ports.data === undefined && !ports.isError) return undefined;
  const port = ports.data?.ports[0]?.port ?? FALLBACK_PORT;
  return `http://localhost:${port}/`;
}

function Toolbar(props: {
  address: string;
  mobile: boolean;
  onAddress: (value: string) => void;
  onGo: () => void;
  onMobile: (mobile: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    props.onGo();
  };
  return (
    <div className="flex h-12 flex-none items-center gap-1 border-b border-line px-2.5">
      <button
        type="button"
        className="icon-btn size-7"
        aria-label={t("ide.browser.reload")}
        onClick={props.onGo}
      >
        <Icon d={paths.refresh} size={16} />
      </button>
      <form onSubmit={submit} className="mx-1 flex min-w-0 flex-1">
        <input
          className="input mono h-[30px] min-w-0 flex-1 px-2.5 text-[12.5px]"
          aria-label={t("ide.browser.address")}
          value={props.address}
          onChange={(event) => props.onAddress(event.target.value)}
          spellCheck={false}
        />
      </form>
      <div className="seg p-0.5">
        {[false, true].map((mobile) => (
          <button
            key={String(mobile)}
            type="button"
            className={cn("h-6 px-[7px]", props.mobile === mobile && "on")}
            aria-label={t(mobile ? "ide.browser.phone" : "ide.browser.desktop")}
            aria-pressed={props.mobile === mobile}
            onClick={() => props.onMobile(mobile)}
          >
            <Icon d={mobile ? paths.phone : paths.browser} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** The 560 px column of the project's browser (Code-navigateur), on while shown. */
export function BrowserPanel(props: Ids & { onClose: () => void }) {
  const { t } = useTranslation("projects");
  const browser = useProjectBrowser(props.workspaceId, props.projectId);
  const [address, setAddress] = useState<string | undefined>(undefined);
  const [opened, setOpened] = useState(false);
  const first = useFirstUrl(props, !opened);
  const [mobile, setMobile] = useState(false);
  const shown = address ?? first ?? "";
  const ready = browser.start.isSuccess;
  const open = browser.navigate.mutate;

  // The first page opens once, as soon as the browser and the port are known.
  useEffect(() => {
    if (opened || !ready || first === undefined) return;
    setOpened(true);
    open({ url: first, mobile: false });
  }, [opened, ready, first, open]);

  const go = (url: string, phone: boolean) => {
    setAddress(url);
    if (ready) open({ url, mobile: phone });
  };
  const error = browser.start.error ?? browser.navigate.error;
  return (
    <aside className="flex w-[560px] flex-none flex-col border-l border-line bg-panel">
      <div className="flex h-11 flex-none items-center gap-2 border-b border-line px-3">
        <Icon d={paths.browser} size={14} />
        <span className="text-[13px] font-medium">
          {t("ide.browser.title")}
        </span>
        <span className="flex-1" />
        <button
          type="button"
          className="icon-btn size-7"
          aria-label={t("ide.browser.close")}
          onClick={props.onClose}
        >
          <Icon d={paths.close} size={16} />
        </button>
      </div>
      <Toolbar
        address={shown}
        mobile={mobile}
        onAddress={setAddress}
        onGo={() => go(shown, mobile)}
        onMobile={(phone) => {
          setMobile(phone);
          go(shown, phone);
        }}
      />
      {error ? (
        <p role="alert" className="px-3 py-2 text-danger text-sm">
          {errorText(error)}
        </p>
      ) : null}
      {ready ? (
        <Screen
          url={browserScreenUrl(props.workspaceId, props.projectId)}
          control
          className="min-h-0 flex-1"
        />
      ) : (
        <p className="t3 grid flex-1 place-items-center text-sm">
          {t("ide.browser.starting")}
        </p>
      )}
    </aside>
  );
}
